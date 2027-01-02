import { once } from 'node:events';
import { readFile, realpath, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname, join, resolve } from 'node:path';

import { digest } from '../../generator/generated-assets';
import { replaceFile } from '../../filesystem/atomic-file';
import { withProjectWrite, WriteConflict, type VerifyLock } from '../../filesystem/project-write';
import { resolveReactPaths } from '../../react/react-files';
import { buildGallery, type GalleryConfig } from './gallery-build';
import { importUploads } from './gallery-import';
import { reviewUploads, validUploads } from './upload-review';
import { getMappingWarning } from '../../generator/font-state';
import { generationDefaults, resolveGenerationConfig } from '../../config/generation-config';
import { configFilename, parseProjectConfig, readProjectConfig, type IProjectConfig } from '../../config/project-config';

const host = '127.0.0.1';
const shell = { file: 'index.html', type: 'text/html; charset=utf-8' };
const assets = new Map([
    ['/', shell],
    ['/config', shell],
    ['/app.js', { file: 'app.js', type: 'text/javascript; charset=utf-8' }],
    ['/app.css', { file: 'app.css', type: 'text/css; charset=utf-8' }]
]);
const maxBody = 8 * 1024 * 1024;
const maxConfigBody = 256 * 1024;

function json(response: ServerResponse, status: number, body: unknown) {
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(body));
}

async function readJson(request: IncomingMessage, limit: number): Promise<unknown> {
    const chunks: Buffer[] = [];
    let size = 0;

    for await (const chunk of request) {
        size += chunk.length;

        if (size <= limit) {
            chunks.push(chunk);
        }
    }

    if (size > limit) {
        return undefined;
    }

    try {
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
        return undefined;
    }
}

async function galleryConfig(saved: IProjectConfig | undefined, filename: string): Promise<GalleryConfig> {
    if (!saved?.inputDir) {
        throw new Error(`Set inputDir in ${filename} before running icon-gen dev.`);
    }

    const input = await stat(saved.inputDir).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') {
            throw error;
        }
    });

    if (!input?.isDirectory()) {
        throw new Error(`SVG input folder does not exist: ${saved.inputDir}`);
    }

    const config = resolveGenerationConfig({
        ...saved, inputDir: saved.inputDir, outputDir: saved.outputDir ?? resolve(generationDefaults.outputDir)
    });

    if (config.reactComponent) {
        resolveReactPaths(config.reactComponent, config.outputDir, config.name, config.reactComponentName);
    }

    return { ...config, gallery: saved.gallery };
}

export async function startGallery(configPath?: string): Promise<string> {
    const filename = resolve(configPath ?? configFilename);
    let activeVersion = '';
    const saved = await readProjectConfig(configPath, contents => { activeVersion = digest(contents); });
    let config = await galleryConfig(saved, configPath ?? configFilename);
    let current = await buildGallery(config);
    let pending = Promise.resolve();

    async function enqueueWrite(response: ServerResponse, action: (verify: VerifyLock) => Promise<{ status: number; body: unknown }>) {
        const work = pending.then(() => { return withProjectWrite(dirname(filename), action); });
        pending = work.then(() => { return undefined; }, () => { return undefined; });
        // A client can start another write as soon as it receives this response.
        const { status, body } = await work;
        json(response, status, body);
    }

    async function saveConfig(contents: string, version: string, verify: VerifyLock) {
        const conflict = new WriteConflict('The config changed on disk. Reload Config to load the current file.');
        async function currentTarget() {
            try {
                const path = await realpath(filename);
                if (digest(await readFile(path)) !== version) {
                    throw conflict;
                }
                return path;
            } catch (error) {
                const code = (error as NodeJS.ErrnoException).code;
                if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'EISDIR') {
                    throw conflict;
                }
                throw error;
            }
        }
        const target = await currentTarget();

        let next, build, warning;

        try {
            next = await galleryConfig(parseProjectConfig(contents, filename), filename);
            build = await buildGallery(next);
            warning = await getMappingWarning(next);
            const component = next.reactComponent;

            if (component && next.reactComponentName !== config.reactComponentName &&
                (await stat(component).catch((error: NodeJS.ErrnoException) => {
                    if (error.code !== 'ENOENT') { throw error; }
                }))?.isFile()) {
                const message = `Copied JSX uses ${next.reactComponentName}. Update the named export in ${component} and your imports. Existing components are preserved.`;
                warning = [warning, message].filter(Boolean).join(' ');
            }
        } catch (error) {
            return { status: 400, body: { error: error instanceof Error ? error.message : String(error) } };
        }

        await replaceFile(target, contents, async () => {
            if (await currentTarget() !== target) {
                throw conflict;
            }
            await verify();
        });
        activeVersion = digest(contents);
        config = next;
        current = build;
        return { status: 200, body: { path: filename, contents, version: activeVersion, warning } };
    }

    const server = createServer((request, response) => {
        handle(request, response).catch(error => {
            json(response, error instanceof WriteConflict ? 409 : 500, { error: error instanceof Error ? error.message : String(error) });
        });
    });

    async function handle(request: IncomingMessage, response: ServerResponse) {
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader('X-Content-Type-Options', 'nosniff');
        const authority = `${host}:${(server.address() as AddressInfo).port}`;
        const { url = '', method, headers } = request;

        if (headers.host !== authority) {
            return response.writeHead(403).end();
        }

        const font = url === current.props.fontUrl ? current.font : undefined;
        const resource = font ?? assets.get(url);

        if (resource) {
            if (method !== 'GET' && method !== 'HEAD') {
                return response.writeHead(405, { Allow: 'GET, HEAD' }).end();
            }

            const isFont = 'bytes' in resource;
            response.setHeader('Content-Type', isFont ? resource.mime : resource.type);

            if (method === 'HEAD') {
                return response.end();
            }

            return response.end(isFont ? resource.bytes : await readFile(join(__dirname, '../../gallery-assets', resource.file)));
        }

        if (url === '/api/gallery' && method === 'GET') {
            return json(response, 200, current.props);
        }

        const isEditing = url === '/api/config';

        if (isEditing && method === 'GET') {
            const contents = await readFile(filename, 'utf8');
            return json(response, 200, { path: filename, contents, version: digest(contents), warning: await getMappingWarning(config) });
        }

        if (!isEditing && url !== '/api/review' && url !== '/api/import') {
            return response.writeHead(404).end();
        }

        if (method !== 'POST') {
            return response.writeHead(405, { Allow: isEditing ? 'GET, POST' : 'POST' }).end();
        }

        if (headers.origin !== 'http://' + authority) {
            return response.writeHead(403).end();
        }

        if (headers['content-type']?.split(';')[0] !== 'application/json') {
            return json(response, 415, { error: 'Send data as JSON.' });
        }

        const payload = await readJson(request, isEditing ? maxConfigBody : maxBody);

        if (isEditing) {
            const { contents, version } = (payload ?? {}) as Record<string, unknown>;

            if (typeof contents !== 'string' || typeof version !== 'string') {
                return json(response, 400, { error: 'Send the config contents and version in a request under 256 KB.' });
            }

            return enqueueWrite(response, verify => { return saveConfig(contents, version, verify); });
        }

        if (!validUploads(payload)) {
            return json(response, 400, { error: 'Choose up to 100 SVG files totaling 4 MB per batch.' });
        }

        if (url === '/api/review') {
            const selected = config;
            const version = activeVersion;
            const rows = await reviewUploads(selected, payload);
            return json(response, 200, { rows, version, warning: await getMappingWarning(selected) });
        }

        return enqueueWrite(response, async verify => {
            const isCurrent = async () => {
                return headers['if-match'] === activeVersion &&
                    await readFile(filename).then(bytes => { return digest(bytes) === activeVersion; }, () => { return false; });
            };
            const conflict = {
                status: 409, body: { error: 'Configuration changed. Reload Config, check the folders and review the upload again.' }
            };

            if (!(await isCurrent())) {
                return conflict;
            }

            const imported = await importUploads(config, payload, () => { return buildGallery(config); }, isCurrent, verify);

            if (!imported) {
                return conflict;
            }

            const { rows, result } = imported;
            current = result ?? current;
            return { status: result ? 200 : 409, body: { rows, imported: Boolean(result) } };
        });
    }

    server.listen(0, host);
    await once(server, 'listening');
    return `http://${host}:${(server.address() as AddressInfo).port}/`;
}
