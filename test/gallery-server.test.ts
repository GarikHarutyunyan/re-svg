import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { promises as fs } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import http, { get, type RequestListener } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { test, type TestContext } from 'node:test';

import { withProjectWrite } from '../src/filesystem/project-write';
import { startGallery } from '../src/gallery/server/gallery-server';

const cli = join(__dirname, '../../../lib/cli.js');
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';

async function reviewAndSend(url: URL, options: RequestInit) {
  if (url.pathname === '/api/import') {
    const review = await fetch(new URL('/api/review', url), options);
    if (!review.ok) { return review; }
    const { version } = await review.json();
    options.headers = { ...options.headers, 'If-Match': version };
  }

  return fetch(url, options);
}

async function galleryFixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), 're-svg-gallery-'));
  let stopServer: (() => Promise<void>) | undefined;
  t.after(async () => {
    await stopServer?.();
    await rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  async function startDev(args: string[], env = process.env): Promise<string> {
    const child = spawn(process.execPath, [cli, ...args], { cwd: directory, env });
    const closed = once(child, 'close');
    const output = createInterface({ input: child.stdout });
    let errors = '';
    child.stderr.setEncoding('utf8').on('data', chunk => { errors += chunk; });
    stopServer = async () => {
      output.close();
      child.kill();
      await closed;
    };

    const [line] = await Promise.race([
      once(output, 'line', { signal: AbortSignal.timeout(10000) }),
      closed.then(() => { throw new Error(`Gallery exited: ${errors}`); })
    ]);
    const url = String(line).match(/^Re Svg gallery: (http:\/\/127\.0\.0\.1:\d+\/$)/)?.[1];
    assert.ok(url, `Missing loopback URL in ${line}`);
    return url;
  }

  return { directory, startDev };
}

test('a project lock covers CLI overrides, gallery saves and imports across directory aliases', async t => {
  const { directory, startDev } = await galleryFixture(t);
  const root = join(directory, 'app');
  const alias = join(directory, 'alias');
  await mkdir(join(root, 'icons'), { recursive: true });
  await symlink(root, alias, 'junction');
  const path = join(root, 'custom.json');
  const contents = JSON.stringify({ inputDir: 'icons', outputDir: 'assets' });
  await writeFile(path, contents);
  const url = new URL(await startDev(['dev', '--config', path]));
  const headers = { Origin: url.origin, 'Content-Type': 'application/json' };
  const { version } = await (await fetch(new URL('/api/config', url))).json();
  const save = () => fetch(new URL('/api/config', url), {
    method: 'POST', headers, body: JSON.stringify({ contents: contents + '\n', version })
  });
  const upload = () => reviewAndSend(new URL('/api/import', url), {
    method: 'POST', headers, body: JSON.stringify([{ original: 'check.svg', name: 'check', svg }])
  });

  await withProjectWrite(alias, async () => {
    const run = spawnSync(process.execPath, [cli, '--config', path, '--output', 'other'], { cwd: directory, encoding: 'utf8' });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /Project is locked/);
    for (const response of [await save(), await upload()]) {
      assert.equal(response.status, 409);
      assert.match((await response.json()).error, /Project is locked/);
    }
    assert.equal(await readFile(path, 'utf8'), contents);
    assert.deepEqual(await readdir(join(root, 'icons')), []);
    assert.deepEqual((await readdir(root)).sort(), ['.re-svg', 'custom.json', 'icons']);
    assert.deepEqual((await readdir(directory)).sort(), ['alias', 'app']);
  });

  assert.equal((await save()).status, 200);
  assert.equal((await upload()).status, 200);
  assert.equal(await readFile(join(root, 'icons/check.svg'), 'utf8'), svg);
});

test('serves the configured gallery on loopback without generating files', async t => {
  const { directory, startDev } = await galleryFixture(t);
  await mkdir(join(directory, 'icons'));
  await writeFile(join(directory, 're-svg.config.json'), JSON.stringify({
    inputDir: './icons',
    outputDir: './assets',
    name: '<preview> & icons'
  }));

  const url = await startDev(['dev']);
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') ?? '', /^text\/html/);
  const html = await response.text();
  assert.match(html, /Re Svg icon gallery/);
  const app = await fetch(new URL('/app.js', url));
  assert.equal(app.status, 200);
  assert.match(app.headers.get('content-type') ?? '', /javascript/);
  assert.ok((await app.text()).length > 1000);
  assert.doesNotMatch(html, /<dl|SVG input|Generated output/);

  assert.deepEqual((await readdir(directory)).sort(), ['icons', 're-svg.config.json']);

  const head = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(5000) });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  const post = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(5000) });
  assert.equal(post.status, 405);
  assert.equal(post.headers.get('allow'), 'GET, HEAD');
  const missing = await fetch(new URL('/missing', url), { signal: AbortSignal.timeout(5000) });
  assert.equal(missing.status, 404);

  const untrustedHost = await new Promise<number | undefined>((resolve, reject) => {
    const request = get(url, { headers: { Host: 'example.invalid' }, signal: AbortSignal.timeout(5000) }, result => {
      result.resume();
      resolve(result.statusCode);
    });
    request.on('error', reject);
  });
  assert.equal(untrustedHost, 403);
});

test('loads a custom gallery config and resolves its paths relative to that file', async t => {
  const { directory, startDev } = await galleryFixture(t);
  await mkdir(join(directory, 'settings', 'icon source'), { recursive: true });
  await writeFile(join(directory, 'settings', 'custom.json'), JSON.stringify({ inputDir: 'icon source' }));

  const url = await startDev(['dev', '--config', './settings/custom.json']);
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  assert.equal(response.status, 200);
  const html = await response.text();
  const configPage = await fetch(new URL('/config', url));
  assert.equal(configPage.status, 200);
  assert.equal(await configPage.text(), html);
  const saved = await (await fetch(new URL('/api/config', url))).json();
  assert.equal(saved.path, join(directory, 'settings', 'custom.json'));
  const gallery = await (await fetch(new URL('/api/gallery', url))).json();
  assert.equal(gallery.copyMode, 'name');
  assert.equal(gallery.componentName, undefined);

  const imported = await reviewAndSend(new URL('/api/import', url), {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: new URL(url).origin },
    body: JSON.stringify([{ original: 'check.svg', name: 'check', svg }])
  });
  assert.equal(imported.status, 200, await imported.clone().text());
  assert.deepEqual(await readdir(join(directory, 'settings/icon source')), ['check.svg']);
  const manifest = await readFile(join(directory, 'src/generated/icons/.re-svg/re-svg-icons/codepoints.json'), 'utf8');
  assert.deepEqual(JSON.parse(manifest), { check: 0xf101 });
});

test('reports missing gallery config and invalid input directories before listening', async t => {
  const { directory } = await galleryFixture(t);

  const run = () => { return spawnSync(process.execPath, [cli, 'dev'], { cwd: directory, encoding: 'utf8', timeout: 5000 }); };

  const missingConfig = run();
  assert.ifError(missingConfig.error);
  assert.equal(missingConfig.status, 1);
  assert.match(missingConfig.stderr, /Set inputDir in re-svg\.config\.json/);

  await writeFile(join(directory, 're-svg.config.json'), '{"inputDir":"./missing"}');
  const missingInput = run();
  assert.ifError(missingInput.error);
  assert.equal(missingInput.status, 1);
  assert.match(missingInput.stderr, /SVG input folder does not exist/);
});

test('gallery reports each SVG problem, rechecks changed uploads and accepts a corrected retry', async t => {
  const { directory, startDev } = await galleryFixture(t);
  const input = join(directory, 'icons');
  const output = join(directory, 'assets');
  await mkdir(input);
  await writeFile(join(directory, 're-svg.config.json'), JSON.stringify({
    inputDir: 'icons', outputDir: 'assets', name: 'app', fontTypes: ['woff2']
  }));
  await writeFile(join(input, 'base.svg'), svg);
  const initial = spawnSync(process.execPath, [cli], { cwd: directory, encoding: 'utf8' });
  assert.equal(initial.status, 0, initial.stderr);
  const url = new URL(await startDev(['dev']));
  const send = (path: string, uploads: unknown, version?: string) => {
    const headers = new Headers({ 'Content-Type': 'application/json', Origin: url.origin });

    if (version) {
      headers.set('If-Match', version);
    }

    return fetch(new URL(path, url), {
      method: 'POST', headers, body: JSON.stringify(uploads), signal: AbortSignal.timeout(10000)
    });
  };
  const snapshot = async () => {
    const files = await readdir(output, { recursive: true, withFileTypes: true });
    const contents = new Map<string, Buffer>();

    for (const file of files) {
      if (file.isFile()) {
        const path = join(file.parentPath, file.name);
        contents.set(path, await readFile(path));
      }
    }

    return contents;
  };
  const before = await snapshot();
  const mapping = join(output, '.re-svg/app/codepoints.json');
  const original = JSON.parse(await readFile(mapping, 'utf8'));
  const valid = { original: 'arrow.svg', name: 'arrow-left', svg };
  const mixed = [
    valid,
    { original: 'broken.svg', name: 'broken', svg: '<svg><g></svg>' },
    { original: 'root.svg', name: 'root', svg: '<html/>' },
    { original: 'namespace.svg', name: 'namespace', svg: '<svg xmlns="urn:other"/>' },
    { original: 'legacy.svg', name: 'legacy', svg: '<!DOCTYPE svg>' + svg },
    { original: 'picture.png', name: 'picture', svg },
    { original: 'copy.svg', name: 'base', svg },
    { original: 'bad-name.svg', name: '../outside', svg }
  ];
  const review = await send('/api/review', mixed);
  assert.equal(review.status, 200);
  const { rows } = await review.json();
  assert.deepEqual(rows[0], { filename: 'arrow-left.svg', id: 'arrow-left' });
  assert.match(rows[1].error, /Malformed XML/);
  assert.match(rows[2].error, /<svg> root/);
  assert.match(rows[3].error, /namespace.*xmlns/);
  assert.match(rows[4].error, /Remove the DOCTYPE/);
  assert.match(rows[5].error, /\.svg extension/);
  assert.match(rows[6].error, /already exists/);
  assert.match(rows[7].error, /valid filename/);

  const corrected = [valid, { ...mixed[1], svg }];
  const clean = await (await send('/api/review', corrected)).json();
  assert.deepEqual(clean.rows[1], { filename: 'broken.svg', id: 'broken' });

  // Bypass the dialog and change the content after a successful review.
  const rejected = await send('/api/import', mixed.slice(0, 2), clean.version);
  assert.equal(rejected.status, 409);
  assert.deepEqual(await rejected.json(), { imported: false, rows: rows.slice(0, 2) });
  assert.deepEqual(await readdir(input), ['base.svg']);
  assert.equal(await readFile(join(input, 'base.svg'), 'utf8'), svg);
  assert.deepEqual(await snapshot(), before);

  const retry = await send('/api/import', corrected, clean.version);
  assert.equal(retry.status, 200, await retry.clone().text());
  assert.equal((await retry.json()).imported, true);
  assert.deepEqual((await readdir(input)).sort(), ['arrow-left.svg', 'base.svg', 'broken.svg']);
  const saved = JSON.parse(await readFile(mapping, 'utf8'));
  assert.equal(saved.base, original.base);
  assert.equal(typeof saved['arrow-left'], 'number');
  assert.equal(typeof saved.broken, 'number');
  assert.equal(new Set([saved.base, saved['arrow-left'], saved.broken]).size, 3);
});

test('reviews and imports a renamed bulk SVG batch, then preserves its order across CLI generation', async t => {
  const { directory, startDev } = await galleryFixture(t);
  const input = join(directory, 'icons');
  const output = join(directory, 'assets');
  await mkdir(input);
  await writeFile(join(directory, 're-svg.config.json'), JSON.stringify({
    inputDir: 'icons', outputDir: 'assets', name: 'test-icons', fontTypes: ['woff2'], assetTypes: ['css'],
    react: { componentPath: 'Icon.tsx' }
  }));
  await writeFile(join(input, 'base.svg'), svg);
  const initial = spawnSync(process.execPath, [cli], { cwd: directory, encoding: 'utf8' });
  assert.equal(initial.status, 0, initial.stderr);
  const url = await startDev(['dev']);
  const origin = new URL(url).origin;

  const request = (path: string, uploads: unknown, source = origin) => { return reviewAndSend(new URL(path, url), {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: source },
    body: JSON.stringify(uploads), signal: AbortSignal.timeout(10000)
  }); };

  const valid = [
    { original: 'First.svg', name: 'arrow-left', svg },
    {
      original: 'Second.svg', name: 'check',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M100 100h440v440H100z"/></svg>'
    }
  ];
  const blocked = await request('/api/import', valid, 'http://example.invalid');
  assert.equal(blocked.status, 403);

  for (const invalid of [null, [], [null], [{ name: 'bad' }], Array(101).fill(valid[0]),
    [{ ...valid[0], name: 'a'.repeat(256) }], [{ ...valid[0], svg: 'a'.repeat(4 * 1024 * 1024 + 1) }]]) {
    assert.equal((await request('/api/import', invalid)).status, 400);
  }

  const review = await request('/api/review', [
    ...valid, { original: 'picture.png', name: 'picture', svg },
    { original: 'bad.svg', name: 'bad', svg: '<svg><path></svg>' },
    { original: 'outside.svg', name: '../outside', svg },
    { original: 'again.svg', name: 'base', svg },
    { original: 'duplicate.svg', name: 'arrow_left', svg }
  ]);
  assert.equal(review.status, 200);
  const rows = (await review.json()).rows as { filename: string; id: string; error?: string }[];
  assert.equal(rows[0].filename, 'arrow-left.svg');
  assert.equal(rows[1].id, 'check');
  assert.deepEqual(rows.map(row => { return Boolean(row.error); }), [true, false, true, true, true, true, true]);
  assert.deepEqual(await readdir(input), ['base.svg']);

  const previous = await (await fetch(new URL('/api/gallery', url))).json();
  assert.ok(previous.fontUrl);
  const imported = await request('/api/import', valid);
  assert.equal(imported.status, 200, await imported.clone().text());
  assert.equal((await imported.json()).imported, true);
  assert.deepEqual(await readdir(input), ['arrow-left.svg', 'base.svg', 'check.svg']);
  assert.equal((await fetch(new URL('/build/previous/gallery.js', url))).status, 404);
  assert.match(await readFile(join(directory, 'Icon.tsx'), 'utf8'), /export const Icon = /);
  const styles = await fetch(new URL('/app.css', url));
  const stylesheet = await styles.text();
  assert.doesNotMatch(stylesheet, /data:font/);
  assert.match(stylesheet, /grid-template-columns/);
  assert.match(stylesheet, /ConfigEditor/);
  const snapshot = await (await fetch(new URL('/api/gallery', url))).json();
  assert.ok(snapshot.state.codepoints['arrow-left']);
  assert.equal(snapshot.state.codepoints.base, previous.state.codepoints.base);
  assert.equal(snapshot.state.fontHashes, undefined);
  assert.match(snapshot.fontUrl, /^\/api\/fonts\/[a-f0-9]{64}\.woff2$/);
  const font = await fetch(new URL(snapshot.fontUrl, url));
  assert.equal(font.headers.get('content-type'), 'font/woff2');
  assert.deepEqual(Buffer.from(await font.arrayBuffer()), await readFile(join(output, 'test-icons.woff2')));
  const head = await fetch(new URL(snapshot.fontUrl, url), { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.equal((await fetch(new URL(previous.fontUrl, url))).status, 404);
  assert.equal((await fetch(new URL('/api/fonts/unknown.ttf', url))).status, 404);

  const statePath = join(output, '.re-svg', 'test-icons', 'gallery.json');
  const before = JSON.parse(await readFile(statePath, 'utf8'));
  const competing = await request('/api/import', valid);
  assert.equal(competing.status, 409);
  await writeFile(join(input, 'newest.svg'), svg);
  const build = spawnSync(process.execPath, [cli], { cwd: directory, encoding: 'utf8' });
  assert.equal(build.status, 0, build.stderr);
  const state = JSON.parse(await readFile(statePath, 'utf8'));
  assert.equal(state.codepoints.check, before.codepoints.check);
  assert.equal(state.batches.check, state.batches['arrow-left']);
  assert.ok(state.batches.check > state.batches.base);
  assert.ok(state.batches.newest > state.batches.check);
});

test('gallery imports preserve customized wrappers and glyphs with only the required React CSS', async t => {
  const { directory, startDev } = await galleryFixture(t);
  const input = join(directory, 'icons');
  await mkdir(input);
  await writeFile(join(input, 'base.svg'), svg);
  await writeFile(join(directory, 're-svg.config.json'), JSON.stringify({
    inputDir: 'icons', outputDir: 'assets', name: 'test-icons', fontTypes: ['woff2'],
    assetTypes: [], react: { componentPath: 'Icon.tsx' }
  }));
  const initial = spawnSync(process.execPath, [cli], { cwd: directory, encoding: 'utf8' });
  assert.equal(initial.status, 0, initial.stderr);
  const output = join(directory, 'assets');
  const mapping = join(output, '.re-svg/test-icons/codepoints.json');
  const original = JSON.parse(await readFile(mapping, 'utf8'));
  assert.equal(original.base, 0xf101);
  await writeFile(join(directory, 'Icon.tsx'), 'invalid React source !!!');
  const url = await startDev(['dev']);
  const response = await reviewAndSend(new URL('/api/import', url), {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: new URL(url).origin },
    body: JSON.stringify([{ original: 'add.svg', name: 'add', svg }])
  });
  assert.equal(response.status, 200, await response.clone().text());
  assert.equal((await response.json()).imported, true);
  const data = await (await fetch(new URL('/api/gallery', url))).json();
  assert.deepEqual(Object.keys(data.state.codepoints).sort(), ['add', 'base']);
  assert.equal(await readFile(join(directory, 'Icon.tsx'), 'utf8'), 'invalid React source !!!');
  assert.deepEqual(await readdir(input), ['add.svg', 'base.svg']);
  const updated = JSON.parse(await readFile(mapping, 'utf8'));
  assert.equal(updated.base, original.base);
  assert.equal(updated.add, 0xf102);
  assert.deepEqual((await readdir(output)).sort(), [
    '.re-svg', 'test-icons.css', 'test-icons.icon-data.ts', 'test-icons.woff2'
  ]);
  assert.match(await readFile(join(output, 'test-icons.css'), 'utf8'), /url\("\.\/test-icons\.woff2\?/);
});

test('gallery checks live output ownership before publishing uploads or state', async t => {
  const { directory, startDev } = await galleryFixture(t);
  await mkdir(join(directory, 'icons'));
  const config = { inputDir: 'icons', outputDir: 'assets', name: 'package', fontTypes: ['woff'], assetTypes: ['css'] };
  await writeFile(join(directory, 're-svg.config.json'), JSON.stringify(config));
  const output = join(directory, 'assets');
  await mkdir(output);
  const filename = join(output, 'package.css');
  const original = '{"name":"app","private":true}';
  await writeFile(filename, original);
  const url = await startDev(['dev']);
  const response = await reviewAndSend(new URL('/api/import', url), {
    method: 'POST', headers: { Origin: new URL(url).origin, 'Content-Type': 'application/json' },
    body: JSON.stringify([{ original: 'new.svg', name: 'new', svg }])
  });
  assert.equal(response.ok, false);
  assert.match((await response.json()).error, /Refusing to overwrite.*package\.css/);
  assert.equal(await readFile(filename, 'utf8'), original);
  assert.deepEqual(await readdir(join(directory, 'icons')), []);
  assert.deepEqual((await readdir(output)).sort(), ['.re-svg', 'package.css']);
  assert.deepEqual(await readdir(join(output, '.re-svg/package')), []);
});

test('gallery warns on config save and upload review until the old mapping is restored', async t => {
  const { directory, startDev } = await galleryFixture(t);
  await mkdir(join(directory, 'icons'));
  await writeFile(join(directory, 'icons/zeta.svg'), svg);
  const config = { inputDir: 'icons', outputDir: 'assets', name: 'demo', fontTypes: ['woff'] };
  await writeFile(join(directory, 're-svg.config.json'), JSON.stringify(config));
  const first = spawnSync(process.execPath, [cli], { cwd: directory, encoding: 'utf8' });
  assert.equal(first.status, 0, first.stderr);
  const url = await startDev(['dev']);
  const endpoint = new URL('/api/config', url);
  const file = await (await fetch(endpoint)).json();
  assert.equal(file.warning, undefined);

  const post = async (path: string, body: unknown) => {
    const response = await reviewAndSend(new URL(path, url), {
      method: 'POST', headers: { Origin: new URL(url).origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    assert.equal(response.status, 200, await response.clone().text());
    return response.json();
  };

  const contents = JSON.stringify({ ...config, codepointsFile: 'new.json' });
  const updated = await post('/api/config', { contents, version: file.version });
  assert.match(updated.warning, /may reassign existing icons/);
  assert.equal((await (await fetch(endpoint)).json()).warning, updated.warning);
  const uploads = [{ original: 'alpha.svg', name: 'alpha', svg }];
  assert.equal((await post('/api/review', uploads)).warning, updated.warning);
  await assert.rejects(readFile(join(directory, 'new.json')), { code: 'ENOENT' });
  const state = join(directory, 'assets/.re-svg/demo');
  const original = await readFile(join(state, 'codepoints.json'));
  await rm(join(state, 'codepoints.json'));
  await rm(join(state, 'gallery.json'));
  assert.equal((await (await fetch(endpoint)).json()).warning, updated.warning);
  assert.equal((await post('/api/review', uploads)).warning, updated.warning);
  await assert.rejects(readFile(join(directory, 'new.json')), { code: 'ENOENT' });

  await writeFile(join(directory, 'new.json'), original);
  assert.equal((await post('/api/review', uploads)).warning, undefined);
  await post('/api/import', uploads);
  assert.equal(JSON.parse(await readFile(join(directory, 'new.json'), 'utf8')).zeta, 0xf101);
});

test('a config changed during staging returns a conflict and leaves the running gallery unchanged', async t => {
  const { directory } = await galleryFixture(t);
  const filename = join(directory, 're-svg.config.json');
  const settings = (name: string) => JSON.stringify({ inputDir: 'icons', outputDir: 'assets', name });
  await mkdir(join(directory, 'icons'));
  await writeFile(filename, settings('initial'));

  // Keep this server in process to inject the external edit at the exact staging boundary.
  const server = http.createServer();
  const listen = t.mock.method(http, 'createServer', (handler: RequestListener) => server.on('request', handler));
  t.after(() => { server.close(); });
  const url = await startGallery(filename);
  listen.mock.restore();
  const endpoint = new URL('/api/config', url);
  const gallery = async () => (await fetch(new URL('/api/gallery', url))).json();
  const before = await gallery();
  const version = async () => (await (await fetch(endpoint)).json()).version;
  const save = async () => fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: endpoint.origin },
    body: JSON.stringify({ contents: settings('draft'), version: await version() })
  });

  const open = fs.open;
  const stage = t.mock.method(fs, 'open', async (path: string, flags: string) => {
    const file = await open(path, flags);
    if (path.endsWith('.tmp')) {
      await writeFile(filename, settings('external'));
    }
    return file;
  });
  const conflict = await save();
  stage.mock.restore();
  assert.equal(conflict.status, 409);
  assert.match((await conflict.json()).error, /Reload Config/);
  assert.equal(await readFile(filename, 'utf8'), settings('external'));
  assert.deepEqual(await gallery(), before);

  // An editor can save again while the gallery reads back the staged bytes.
  const read = fs.readFile;
  let hasEdited = false;
  const validate = t.mock.method(fs, 'readFile', async (path: string, ...args: unknown[]) => {
    const bytes = await Reflect.apply(read, fs, [path, ...args]);
    if (!hasEdited && path.endsWith('.tmp')) {
      hasEdited = true;
      await writeFile(filename, settings('later-edit'));
    }
    return bytes;
  });
  const lateConflict = await save();
  validate.mock.restore();
  assert.equal(hasEdited, true);
  assert.equal(lateConflict.status, 409);
  assert.match((await lateConflict.json()).error, /Reload Config/);
  assert.equal(await readFile(filename, 'utf8'), settings('later-edit'));
  assert.deepEqual(await gallery(), before);
  assert.deepEqual((await readdir(directory)).sort(), ['.re-svg', 'icons', 're-svg.config.json']);
  assert.equal((await save()).status, 200);
  assert.equal(await readFile(filename, 'utf8'), settings('draft'));
});

test('saves the selected config file and applies its settings to the running gallery', async t => {
  const { directory, startDev } = await galleryFixture(t);
  const settings = join(directory, 'settings');
  const filename = join(settings, 'custom.json');
  const defaultFile = join(directory, 're-svg.config.json');
  const initial = '{"inputDir":"icons","outputDir":"assets","name":"old-icons"}\n';
  const updated = '{\n  "inputDir": "new-icons",\n  "outputDir": "new-assets",\n  "name": "new-font",\n  "fontTypes": ["woff2"],\n  "assetTypes": ["css"],\n  "gallery": {"copyOnClick": "component"}\n}\n';
  await mkdir(join(settings, 'icons'), { recursive: true });
  await mkdir(join(settings, 'new-icons'));
  await writeFile(filename, initial);
  await writeFile(defaultFile, '{}');

  const url = await startDev(['dev', '--config', './settings/custom.json']);
  const configPage = await fetch(new URL('/config', url));
  assert.equal(configPage.status, 200);
  assert.match(await configPage.text(), /src="\/app\.js"/);
  const endpoint = new URL('/api/config', url);
  const original = await (await fetch(endpoint)).json() as { path: string; contents: string; version: string };
  assert.equal(original.path, filename);
  assert.equal(original.contents, initial);

  const origin = new URL(url).origin;

  const save = (contents: string, version = original.version, source = origin) => { return fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: source },
    body: JSON.stringify({ contents, version }),
    signal: AbortSignal.timeout(10000)
  }); };

  assert.equal((await save(updated, original.version, 'http://example.invalid')).status, 403);
  assert.equal((await save('{')).status, 400);
  assert.equal((await save('{"inputDir":"missing"}')).status, 400);
  assert.equal((await save('{"inputDir":"icons","unknown":true}')).status, 400);
  assert.equal((await save('{"inputDir":"icons","gallery":{"copyOnClick":"invalid"}}')).status, 400);
  for (const invalid of [
    { react: { componentName: 'AppIcon' } },
    { react: { componentPath: 'Icon.tsx', componentName: 'IconName' } },
    { react: { componentPath: 'Icon.tsx', componentName: 'invalid-name' } },
    { react: { componentPath: 'Icon.txt' } },
    { fontTypes: ['unsupported'] },
    { assetTypes: ['unsupported'] },
    { fontTypes: ['svg'] },
    { assetTypes: ['html'] }
  ]) {
    const response = await save(JSON.stringify({ inputDir: 'icons', ...invalid }));
    assert.equal(response.status, 400, await response.clone().text());
    assert.equal(await readFile(filename, 'utf8'), initial);
    assert.equal((await (await fetch(new URL('/api/gallery', url))).json()).font, 'old-icons');
  }
  assert.equal(await readFile(filename, 'utf8'), initial);

  const batch = JSON.stringify([{ original: 'new.svg', name: 'new', svg }]);
  const headers = { Origin: origin, 'Content-Type': 'application/json' };
  const review = await fetch(new URL('/api/review', url), { method: 'POST', headers, body: batch });
  const { version } = await review.json();
  const approve = (token: string) => {
    return fetch(new URL('/api/import', url), { method: 'POST', headers: { ...headers, 'If-Match': token }, body: batch });
  };
  const saved = await save(updated);
  assert.equal((await approve(version)).status, 409);
  assert.deepEqual(await readdir(join(settings, 'icons')), []);
  assert.deepEqual(await readdir(join(settings, 'new-icons')), []);
  assert.equal(saved.status, 200, await saved.clone().text());
  const written = await saved.json() as { contents: string; version: string };
  assert.equal(written.contents, updated);
  assert.notEqual(written.version, original.version);
  assert.equal(await readFile(filename, 'utf8'), updated);
  assert.equal(await readFile(defaultFile, 'utf8'), '{}');
  const html = await (await fetch(url)).text();
  const snapshot = await (await fetch(new URL('/api/gallery', url))).json();
  assert.equal(snapshot.font, 'new-font');
  assert.ok(html.includes('/app.js') && html.includes('/app.css'));
  assert.equal(snapshot.copyMode, 'component');

  assert.equal(await readFile(join(settings, 'new-assets', '.re-svg/new-font/codepoints.json'), 'utf8').catch(error => { return error.code; }), 'ENOENT');

  const imported = await reviewAndSend(new URL('/api/import', url), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify([{ original: 'added.svg', name: 'added', svg }]),
    signal: AbortSignal.timeout(10000)
  });
  assert.equal(imported.status, 200, await imported.clone().text());
  assert.deepEqual(await readdir(join(settings, 'icons')), []);
  assert.deepEqual(await readdir(join(settings, 'new-icons')), ['added.svg']);
  assert.ok(JSON.parse(await readFile(join(settings, 'new-assets', '.re-svg/new-font/codepoints.json'), 'utf8')).added);

  const externallyEdited = updated.replace('new-font', 'another-font');
  await writeFile(filename, externallyEdited);
  assert.equal((await approve(written.version)).status, 409);
  assert.deepEqual(await readdir(join(settings, 'new-icons')), ['added.svg']);
  assert.equal((await save(initial, written.version)).status, 409);
  assert.equal(await readFile(filename, 'utf8'), externallyEdited);
  assert.equal((await (await fetch(endpoint)).json()).contents, externallyEdited);
});

test('the CLI rejects unknown commands without generating files', async t => {
  const { directory } = await galleryFixture(t);
  const result = spawnSync(process.execPath, [cli, 'unknown-command'], { cwd: directory, encoding: 'utf8', timeout: 5000 });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Unknown command 'unknown-command'/);
  assert.deepEqual(await readdir(directory), []);
});

test('saves explicit empty companion assets and imports without restoring defaults', async t => {
  const { directory, startDev } = await galleryFixture(t);
  await mkdir(join(directory, 'icons'));
  const filename = join(directory, 're-svg.config.json');
  await writeFile(filename, JSON.stringify({ inputDir: 'icons', outputDir: 'assets', fontTypes: ['woff'] }));
  const url = await startDev(['dev']);
  const file = await (await fetch(new URL('/api/config', url))).json();
  const contents = JSON.stringify({ ...JSON.parse(file.contents), assetTypes: [] });
  const saved = await fetch(new URL('/api/config', url), {
    method: 'POST', headers: { Origin: new URL(url).origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents, version: file.version })
  });
  assert.equal(saved.status, 200, await saved.clone().text());
  assert.deepEqual(JSON.parse(await readFile(filename, 'utf8')).assetTypes, []);
  assert.deepEqual((await readdir(directory)).sort(), ['.re-svg', 'icons', 're-svg.config.json']);
  assert.deepEqual(await readdir(join(directory, '.re-svg')), []);
  const response = await reviewAndSend(new URL('/api/import', url), {
    method: 'POST', headers: { Origin: new URL(url).origin, 'Content-Type': 'application/json' },
    body: JSON.stringify([{ original: 'check.svg', name: 'check', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>' }])
  });
  assert.equal(response.status, 200, await response.clone().text());
  assert.deepEqual((await readdir(join(directory, 'assets'))).sort(), ['.re-svg', 're-svg-icons.woff']);
});

test('warns about renamed exports only for existing wrappers', async t => {
  const { directory, startDev } = await galleryFixture(t);
  await mkdir(join(directory, 'icons'));
  await writeFile(join(directory, 're-svg.config.json'), '{"inputDir":"icons"}');
  const url = new URL('/api/config', await startDev(['dev']));
  const save = async (componentName: string) => {
    const { version } = await (await fetch(url)).json();
    const contents = JSON.stringify({ inputDir: 'icons', react: { componentPath: 'Icon.tsx', componentName } });
    const response = await fetch(url, {
      method: 'POST', headers: { Origin: url.origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents, version })
    });
    assert.equal(response.status, 200);

    return (await response.json()).warning;
  };
  assert.equal(await save('FirstIcon'), undefined);
  const wrapper = join(directory, 'Icon.tsx');
  await writeFile(wrapper, 'custom');
  assert.equal(await save('FirstIcon'), undefined);
  assert.match(await save('NewIcon'), /Copied JSX uses NewIcon.*export/);
  assert.equal(await readFile(wrapper, 'utf8'), 'custom');
});
