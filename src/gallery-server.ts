import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFile, realpath, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';

import type { AddressInfo } from 'node:net';

import { join, resolve } from 'node:path';

import { replaceFile } from './atomic-file';
import { createReactFiles } from './react-files';
import { buildGallery, type IGalleryBuild, type IGalleryConfig } from './gallery-build';
import { importUploads, reviewUploads, type IUpload } from './gallery-import';
import { configFilename, defaultOutputDir, parseProjectConfig, readProjectConfig, type IProjectConfig } from './project-config';

const host = '127.0.0.1';
const maxBody = 8 * 1024 * 1024;
const maxConfigBody = 256 * 1024;

function send(response: ServerResponse, type: string, contents: string | Uint8Array, head = false): void {
    response.writeHead(200, { 'Content-Type': type });
    response.end(head ? undefined : contents);
}

function json(response: ServerResponse, status: number, body: unknown): void {
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(body));
}

async function readJson(request: IncomingMessage, limit: number): Promise<unknown> {
    const chunks: Buffer[] = [];
    let length = 0;
    for await (const chunk of request) {
        length += chunk.length;

        if (length <= limit) {
            chunks.push(chunk);
        }
    }

    if (length > limit) {
        return undefined;
    }

    try {
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }
    catch {
        return undefined;
    }
}

async function readUploads(request: IncomingMessage): Promise<IUpload[] | undefined> {
    const input = await readJson(request, maxBody);

    if (!Array.isArray(input) || input.length === 0 || input.length > 100 ||
        input.some(item => {
            return !item || typeof item.original !== 'string' || typeof item.name !== 'string' ||
                typeof item.svg !== 'string' || item.original.length > 255 || item.name.length > 255;
        })) {
        return undefined;
    }

    if (input.reduce((size, item) => { return size + Buffer.byteLength(item.svg); }, 0) > 4 * 1024 * 1024) {
        return undefined;
    }

    return input;
}

async function galleryConfig(saved: IProjectConfig | undefined, filename: string): Promise<IGalleryConfig> {
    if (!saved?.inputDir) {
        throw new Error(`Set inputDir in ${filename} before running icon-gen dev.`);
    }

    const input = await stat(saved.inputDir).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') {
            throw error;
        }

        return undefined;
    });

    if (!input?.isDirectory()) {
        throw new Error(`SVG input folder does not exist: ${saved.inputDir}`);
    }

    if (saved.reactComponentName !== undefined && saved.reactComponent === undefined) {
        throw new Error('Set react.componentPath when setting react.componentName.');
    }

    const config = { ...saved, inputDir: saved.inputDir, outputDir: saved.outputDir ?? resolve(defaultOutputDir) };
    const { FontAssetType, OtherAssetType } = await import('@denysvuika/fantasticon');
    for (const [key, supported] of [['fontTypes', Object.values(FontAssetType)], ['assetTypes', Object.values(OtherAssetType)]] as const) {
        if (config[key]?.some(value => { return !(supported as readonly string[]).includes(value); })) {
            throw new Error(`${key} must contain only: ${supported.join(', ')}.`);
        }
    }

    if (config.reactComponent) {
        createReactFiles(config.reactComponent, config.outputDir, config.name ?? 're-svg-icons', {}, config.reactComponentName ?? 'Icon');
    }

    return config;
}

function configVersion(contents: string): string {
    return createHash('sha256').update(contents).digest('hex');
}

export async function startGallery(configPath?: string): Promise<string> {
    const filename = resolve(configPath ?? configFilename);
    let config = await galleryConfig(await readProjectConfig(configPath), configPath ?? configFilename);
    let current = await buildGallery(config);
    const builds = new Map<string, IGalleryBuild>([[current.revision, current]]);
    let pending = Promise.resolve();

    function publish(build: IGalleryBuild) {
        current = build;
        builds.set(build.revision, build);

        if (builds.size > 4) {
            builds.delete(builds.keys().next().value!);
        }
    }

    function enqueue<T>(action: () => Promise<T>): Promise<T> {
        const work = pending.then(action);
        pending = work.then(() => { return undefined; }, () => { return undefined; });
        return work;
    }

    const page = (editing: boolean) => {
        return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Re Svg icon gallery</title>
  <link id="font-styles" rel="stylesheet" href="/build/${current.revision}/gallery.css">
  <script type="module" src="/build/${current.revision}/gallery.js"></script>
</head>
<body>
  <main>
    <h1>Re Svg icon gallery</h1>
    <nav class="gallery-nav" aria-label="Gallery sections">
      <a href="/"${editing ? '' : ' aria-current="page"'}>Gallery</a>
      <a href="/config"${editing ? ' aria-current="page"' : ''}>Config</a>
    </nav>
    <div id="gallery"></div>
  </main>
</body>
</html>`;
    };

    const server = createServer((request, response) => {
        void handle(request, response).catch(error => {
            if (!response.headersSent) {
                json(response, 500, { error: error instanceof Error ? error.message : String(error) });
            }
            else {
                response.end();
            }
        });
    });

    async function handle(request: IncomingMessage, response: ServerResponse) {
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader('X-Content-Type-Options', 'nosniff');
        const authority = `${host}:${(server.address() as AddressInfo).port}`;

        if (request.headers.host !== authority) {
            return response.writeHead(403).end();
        }

        const url = request.url ?? '';

        if (url === '/api/gallery' && request.method === 'GET') {
            return json(response, 200, { props: current.props, fontCss: current.fontCss });
        }

        if (url === '/api/config' && request.method === 'GET') {
            const contents = await readFile(filename, 'utf8');
            return json(response, 200, { path: filename, contents, version: configVersion(contents) });
        }

        if (url === '/api/config' || url === '/api/review' || url === '/api/import') {
            if (request.method !== 'POST') {
                return response.writeHead(405, { Allow: url === '/api/config' ? 'GET, POST' : 'POST' }).end();
            }

            if (request.headers.origin !== `http://${authority}`) {
                return response.writeHead(403).end();
            }

            if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
                return json(response, 415, { error: 'Send data as JSON.' });
            }

            if (url === '/api/config') {
                const payload = await readJson(request, maxConfigBody) as {
                    contents?: unknown;
                    version?: unknown;
                } | undefined;

                if (!payload || typeof payload.contents !== 'string' || typeof payload.version !== 'string') {
                    return json(response, 400, { error: 'Send the config contents and version in a request under 256 KB.' });
                }

                const { contents, version } = payload;
                return enqueue(async () => {
                    const target = await realpath(filename);

                    const changed = async () => { return configVersion(await readFile(target, 'utf8')) !== version; };

                    const conflict = () => { return json(response, 409, { error: 'The config changed on disk. Reload Config to load the current file.' }); };

                    if (await changed()) {
                        return conflict();
                    }

                    let nextConfig: IGalleryConfig;
                    let build: IGalleryBuild;
                    try {
                        nextConfig = await galleryConfig(parseProjectConfig(contents, filename), filename);
                        build = await buildGallery(nextConfig);
                    }
                    catch (error) {
                        return json(response, 400, { error: error instanceof Error ? error.message : String(error) });
                    }

                    if (await changed() || await realpath(filename) !== target) {
                        return conflict();
                    }

                    await replaceFile(target, contents);
                    config = nextConfig;
                    publish(build);
                    return json(response, 200, { path: filename, contents, version: configVersion(contents) });
                });
            }

            const uploads = await readUploads(request);

            if (!uploads) {
                return json(response, 400, { error: 'Choose up to 100 SVG files totaling 4 MB per batch.' });
            }

            if (url === '/api/review') {
                return json(response, 200, { rows: await reviewUploads(config, uploads) });
            }

            const change = await enqueue(async () => {
                const result = await importUploads(config, uploads, () => { return buildGallery(config); });

                if (result.result) {
                    publish(result.result);
                }

                return result;
            });
            return json(response, change.result ? 200 : 409, { rows: change.rows, revision: change.result?.revision });
        }

        if (url === '/gallery-app.js') {
            if (request.method !== 'GET' && request.method !== 'HEAD') {
                return response.writeHead(405, { Allow: 'GET, HEAD' }).end();
            }

            return send(response, 'text/javascript; charset=utf-8', await readFile(join(__dirname, 'gallery-assets/app.js')), request.method === 'HEAD');
        }

        const asset = /^\/build\/([a-f0-9-]+)\/gallery\.(js|css)$/.exec(url);
        const version = asset && builds.get(asset[1]);

        if (url !== '/' && url !== '/config' && !version) {
            return response.writeHead(404).end();
        }

        if (request.method !== 'GET' && request.method !== 'HEAD') {
            return response.writeHead(405, { Allow: 'GET, HEAD' }).end();
        }

        const head = request.method === 'HEAD';

        if (url === '/' || url === '/config') {
            return send(response, 'text/html; charset=utf-8', page(url === '/config'), head);
        }

        if (version && asset?.[2] === 'js') {
            return send(response, 'text/javascript; charset=utf-8', version.js, head);
        }

        if (version) {
            return send(response, 'text/css; charset=utf-8', version.css, head);
        }
    }

    server.listen(0, host);
    await once(server, 'listening');
    return `http://${host}:${(server.address() as AddressInfo).port}/`;
}
