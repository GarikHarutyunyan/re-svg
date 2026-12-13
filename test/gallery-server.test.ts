import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { test, type TestContext } from 'node:test';

const cli = join(__dirname, '../src/cli.js');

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
  const app = await fetch(new URL('/gallery-app.js', url));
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
  assert.match(html, /href="\/config"/);
  const saved = await (await fetch(new URL('/api/config', url))).json();
  assert.equal(saved.path, join(directory, 'settings', 'custom.json'));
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

test('reviews and imports a renamed bulk SVG batch, then preserves its order across CLI generation', async t => {
  const { directory, startDev } = await galleryFixture(t);
  const input = join(directory, 'icons');
  const output = join(directory, 'assets');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';
  await mkdir(input);
  await writeFile(join(directory, 're-svg.config.json'), JSON.stringify({
    inputDir: 'icons', outputDir: 'assets', name: 'test-icons', fontTypes: ['woff2', 'svg'], assetTypes: ['css', 'json'],
    react: { componentPath: 'Icon.tsx' }
  }));
  await writeFile(join(input, 'base.svg'), svg);
  const initial = spawnSync(process.execPath, [cli], { cwd: directory, encoding: 'utf8' });
  assert.equal(initial.status, 0, initial.stderr);
  const svgFont = join(output, 'test-icons.svg');
  const baseGlyph = /<glyph glyph-name="base"[^>]*>/;
  const originalGlyph = (await readFile(svgFont, 'utf8')).match(baseGlyph)?.[0];
  assert.ok(originalGlyph);
  const url = await startDev(['dev']);
  const origin = new URL(url).origin;

  const request = (path: string, uploads: unknown, source = origin) => { return fetch(new URL(path, url), {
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

  const imported = await request('/api/import', valid);
  assert.equal(imported.status, 200, await imported.clone().text());
  const { revision } = await imported.json();
  assert.equal((await readFile(svgFont, 'utf8')).match(baseGlyph)?.[0], originalGlyph);
  assert.deepEqual(await readdir(input), ['arrow-left.svg', 'base.svg', 'check.svg']);
  const bundle = await fetch(new URL(`/build/${revision}/gallery.js`, url));
  assert.match(await bundle.text(), /arrow-left/);
  assert.match(await readFile(join(directory, 'Icon.tsx'), 'utf8'), /export const Icon = /);
  const styles = await fetch(new URL(`/build/${revision}/gallery.css`, url));
  const stylesheet = await styles.text();
  assert.match(stylesheet, /data:/);
  assert.match(stylesheet, /grid-template-columns/);
  assert.match(stylesheet, /config-editor/);
  const snapshot = await (await fetch(new URL('/api/gallery', url))).json();
  assert.ok(snapshot.props.state.codepoints['arrow-left']);
  assert.match(snapshot.fontCss, /@font-face/);
  assert.doesNotMatch(snapshot.fontCss, /config-editor/);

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

test('gallery imports ignore invalid or customized project wrappers', async t => {
  const { directory, startDev } = await galleryFixture(t);
  const input = join(directory, 'icons');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';
  await mkdir(input);
  await writeFile(join(input, 'base.svg'), svg);
  await writeFile(join(directory, 're-svg.config.json'), JSON.stringify({
    inputDir: 'icons', outputDir: 'assets', name: 'test-icons', fontTypes: ['woff2'],
    assetTypes: ['css', 'json'], react: { componentPath: 'Icon.tsx' }
  }));
  await writeFile(join(directory, 'Icon.tsx'), 'invalid React source !!!');
  const url = await startDev(['dev']);
  const response = await fetch(new URL('/api/import', url), {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: new URL(url).origin },
    body: JSON.stringify([{ original: 'add.svg', name: 'add', svg }])
  });
  assert.equal(response.status, 200, await response.clone().text());
  const { revision } = await response.json();
  const bundle = await (await fetch(new URL('/build/' + revision + '/gallery.js', url))).text();
  assert.match(bundle, /base/);
  assert.match(bundle, /add/);
  assert.equal(await readFile(join(directory, 'Icon.tsx'), 'utf8'), 'invalid React source !!!');
  assert.deepEqual(await readdir(input), ['add.svg', 'base.svg']);
});

test('saves the selected config file and applies its settings to the running gallery', async t => {
  const { directory, startDev } = await galleryFixture(t);
  const settings = join(directory, 'settings');
  const filename = join(settings, 'custom.json');
  const defaultFile = join(directory, 're-svg.config.json');
  const initial = '{"inputDir":"icons","outputDir":"assets","name":"old-icons"}\n';
  const updated = '{\n  "inputDir": "new-icons",\n  "outputDir": "new-assets",\n  "name": "new-font",\n  "fontTypes": ["woff2"],\n  "assetTypes": ["css", "json"],\n  "gallery": {"copyOnClick": "component"}\n}\n';
  await mkdir(join(settings, 'icons'), { recursive: true });
  await mkdir(join(settings, 'new-icons'));
  await writeFile(filename, initial);
  await writeFile(defaultFile, '{}');

  const url = await startDev(['dev', '--config', './settings/custom.json']);
  const configPage = await fetch(new URL('/config', url));
  assert.equal(configPage.status, 200);
  assert.match(await configPage.text(), /href="\/config" aria-current="page">Config/);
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
    { react: { componentPath: 'Icon.tsx', componentName: 'IconName' } },
    { react: { componentPath: 'Icon.tsx', componentName: 'invalid-name' } },
    { react: { componentPath: 'Icon.txt' } },
    { fontTypes: ['unsupported'] },
    { assetTypes: ['unsupported'] }
  ]) {
    const response = await save(JSON.stringify({ inputDir: 'icons', ...invalid }));
    assert.equal(response.status, 400, await response.clone().text());
    assert.equal(await readFile(filename, 'utf8'), initial);
    assert.equal((await (await fetch(new URL('/api/gallery', url))).json()).props.font, 'old-icons');
  }
  assert.equal(await readFile(filename, 'utf8'), initial);

  const saved = await save(updated);
  assert.equal(saved.status, 200, await saved.clone().text());
  const written = await saved.json() as { contents: string; version: string };
  assert.equal(written.contents, updated);
  assert.notEqual(written.version, original.version);
  assert.equal(await readFile(filename, 'utf8'), updated);
  assert.equal(await readFile(defaultFile, 'utf8'), '{}');
  const html = await (await fetch(url)).text();
  const snapshot = await (await fetch(new URL('/api/gallery', url))).json();
  assert.equal(snapshot.props.font, 'new-font');
  const script = html.match(/<script type="module" src="([^"]+)"/)?.[1];
  assert.ok(script);
  assert.match(await (await fetch(new URL(script, url))).text(), /"copyMode":\s*"component"/);

  assert.equal(await readFile(join(settings, 'new-assets', 'new-font.json'), 'utf8').catch(error => { return error.code; }), 'ENOENT');

  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';
  const imported = await fetch(new URL('/api/import', url), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify([{ original: 'added.svg', name: 'added', svg }]),
    signal: AbortSignal.timeout(10000)
  });
  assert.equal(imported.status, 200, await imported.clone().text());
  assert.deepEqual(await readdir(join(settings, 'icons')), []);
  assert.deepEqual(await readdir(join(settings, 'new-icons')), ['added.svg']);
  assert.ok(JSON.parse(await readFile(join(settings, 'new-assets', 'new-font.json'), 'utf8')).added);

  const externallyEdited = updated.replace('new-font', 'another-font');
  await writeFile(filename, externallyEdited);
  assert.equal((await save(initial, written.version)).status, 409);
  assert.equal(await readFile(filename, 'utf8'), externallyEdited);
  assert.equal((await (await fetch(endpoint)).json()).contents, externallyEdited);
});

test('demo generates sample icons in a temporary project without changing the working directory', async t => {
  const { directory, startDev } = await galleryFixture(t);
  const files = join(directory, 'temp');
  await mkdir(files);
  const url = await startDev(['demo'], { ...process.env, TEMP: files, TMP: files, TMPDIR: files });
  const response = await fetch(new URL('/api/gallery', url));
  assert.equal(response.status, 200);
  const snapshot = await response.json();
  assert.deepEqual(Object.keys(snapshot.props.state.codepoints).sort(), ['arrow-left', 'check', 'plus']);
  assert.match(snapshot.fontCss, /data:font\/woff2/);
  assert.equal(snapshot.props.copyMode, 'component');
  assert.deepEqual(await readdir(directory), ['temp']);
  const [project] = await readdir(files);
  assert.match(await readFile(join(files, project, 'Icon.tsx'), 'utf8'), /export const Icon/);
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
  const response = await fetch(new URL('/api/import', url), {
    method: 'POST', headers: { Origin: new URL(url).origin, 'Content-Type': 'application/json' },
    body: JSON.stringify([{ original: 'check.svg', name: 'check', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>' }])
  });
  assert.equal(response.status, 200, await response.clone().text());
  assert.deepEqual((await readdir(join(directory, 'assets'))).sort(), ['.re-svg', 're-svg-icons.woff']);
});
