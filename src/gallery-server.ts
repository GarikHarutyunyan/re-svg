import { once } from 'node:events';
import { stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { relative, resolve } from 'node:path';
import { buildGallery, type GalleryBuild } from './gallery-build';
import { importUploads, reviewUploads, type Upload } from './gallery-import';
import { galleryStyle } from './gallery-style';
import { configFilename, defaultFontName, defaultOutputDir, readProjectConfig } from './project-config';

const host = '127.0.0.1';
const maxBody = 8 * 1024 * 1024;

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function send(response: ServerResponse, type: string, contents: string | Uint8Array, head = false): void {
  response.writeHead(200, { 'Content-Type': type });
  response.end(head ? undefined : contents);
}

function json(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

async function readUploads(request: IncomingMessage): Promise<Upload[] | undefined> {
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length <= maxBody) chunks.push(chunk);
  }
  if (length > maxBody) return undefined;
  let input: unknown;
  try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { return undefined; }
  if (!Array.isArray(input) || input.length === 0 || input.length > 100 ||
      input.some(item => !item || typeof item.original !== 'string' || typeof item.name !== 'string' ||
        typeof item.svg !== 'string' || item.original.length > 255 || item.name.length > 255)) return undefined;
  if (input.reduce((size, item) => size + Buffer.byteLength(item.svg), 0) > 4 * 1024 * 1024) return undefined;
  return input;
}

export async function startGallery(configPath?: string): Promise<string> {
  const saved = await readProjectConfig(configPath);
  if (!saved?.inputDir) {
    throw new Error(`Set inputDir in ${configPath ?? configFilename} before running icon-gen dev.`);
  }
  const input = await stat(saved.inputDir).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  });
  if (!input?.isDirectory()) throw new Error(`SVG input folder does not exist: ${saved.inputDir}`);

  const config = { ...saved, inputDir: saved.inputDir, outputDir: saved.outputDir ?? resolve(defaultOutputDir) };
  const font = escapeHtml(config.name ?? defaultFontName);
  const source = escapeHtml(relative(process.cwd(), config.inputDir) || '.');
  const output = escapeHtml(relative(process.cwd(), config.outputDir) || '.');
  let current = await buildGallery(config);
  const builds = new Map<string, GalleryBuild>([[current.revision, current]]);
  let pending = Promise.resolve();
  const page = () => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Re Svg icon gallery</title>
  <link rel="stylesheet" href="/interface.css">
  <link id="font-styles" rel="stylesheet" href="/build/${current.revision}/gallery.css">
  <script type="module" src="/build/${current.revision}/gallery.js"></script>
</head>
<body>
  <main>
    <h1>Re Svg icon gallery</h1>
    <dl class="project">
      <dt>Font</dt><dd>${font}</dd>
      <dt>SVG input</dt><dd><code>${source}</code></dd>
      <dt>Generated output</dt><dd><code>${output}</code></dd>
    </dl>
    <div id="gallery"></div>
  </main>
</body>
</html>`;

  const server = createServer((request, response) => {
    void handle(request, response).catch(error => {
      if (!response.headersSent) json(response, 500, { error: error instanceof Error ? error.message : String(error) });
      else response.end();
    });
  });

  async function handle(request: IncomingMessage, response: ServerResponse) {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    const authority = `${host}:${(server.address() as AddressInfo).port}`;
    if (request.headers.host !== authority) return response.writeHead(403).end();

    const url = request.url ?? '';
    if (url === '/api/review' || url === '/api/import') {
      if (request.method !== 'POST') return response.writeHead(405, { Allow: 'POST' }).end();
      if (request.headers.origin !== `http://${authority}`) return response.writeHead(403).end();
      if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
        return json(response, 415, { error: 'Send SVG data as JSON.' });
      }
      const uploads = await readUploads(request);
      if (!uploads) return json(response, 400, { error: 'Choose up to 100 SVG files totaling 4 MB per batch.' });
      if (url === '/api/review') return json(response, 200, { rows: await reviewUploads(config, uploads) });

      const work = pending.then(async () => {
        const change = await importUploads(config, uploads, () => buildGallery(config));
        if (change.result) {
          current = change.result;
          builds.set(current.revision, current);
          if (builds.size > 4) builds.delete(builds.keys().next().value!);
        }
        return change;
      });
      pending = work.then(() => undefined, () => undefined);
      const change = await work;
      return json(response, change.result ? 200 : 409, { rows: change.rows, revision: change.result?.revision });
    }

    const asset = /^\/build\/([a-f0-9-]+)\/gallery\.(js|css)$/.exec(url);
    const version = asset && builds.get(asset[1]);
    if (url !== '/' && url !== '/interface.css' && !version) return response.writeHead(404).end();
    if (request.method !== 'GET' && request.method !== 'HEAD') return response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    const head = request.method === 'HEAD';
    if (url === '/') return send(response, 'text/html; charset=utf-8', page(), head);
    if (url === '/interface.css') return send(response, 'text/css; charset=utf-8', galleryStyle, head);
    if (version && asset?.[2] === 'js') return send(response, 'text/javascript; charset=utf-8', version.js, head);
    if (version) return send(response, 'text/css; charset=utf-8', version.css, head);
  }

  server.listen(0, host);
  await once(server, 'listening');
  return `http://${host}:${(server.address() as AddressInfo).port}/`;
}
