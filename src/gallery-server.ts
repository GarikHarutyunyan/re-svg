import { once } from 'node:events';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { relative, resolve } from 'node:path';
import { configFilename, defaultFontName, defaultOutputDir, readProjectConfig } from './project-config';

const host = '127.0.0.1';

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export async function startGallery(configPath?: string): Promise<string> {
  const config = await readProjectConfig(configPath);
  if (!config?.inputDir) {
    throw new Error(`Set inputDir in ${configPath ?? configFilename} before running icon-gen dev.`);
  }
  const input = await stat(config.inputDir).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  });
  if (!input?.isDirectory()) throw new Error(`SVG input folder does not exist: ${config.inputDir}`);

  const font = escapeHtml(config.name ?? defaultFontName);
  const source = escapeHtml(relative(process.cwd(), config.inputDir) || '.');
  const output = escapeHtml(relative(process.cwd(), config.outputDir ?? resolve(defaultOutputDir)) || '.');
  const page = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Re Svg icon gallery</title>
</head>
<body>
  <main>
    <h1>Re Svg icon gallery</h1>
    <dl>
      <dt>Font</dt><dd>${font}</dd>
      <dt>SVG input</dt><dd><code>${source}</code></dd>
      <dt>Generated output</dt><dd><code>${output}</code></dd>
    </dl>
  </main>
</body>
</html>`;

  const server = createServer((request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    if (request.headers.host !== `${host}:${(server.address() as AddressInfo).port}`) {
      response.writeHead(403).end();
    } else if (request.url !== '/') {
      response.writeHead(404).end();
    } else if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    } else {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end(request.method === 'HEAD' ? undefined : page);
    }
  });
  server.listen(0, host);
  await once(server, 'listening');

  return `http://${host}:${(server.address() as AddressInfo).port}/`;
}
