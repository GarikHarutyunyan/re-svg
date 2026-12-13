import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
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
    await rm(directory, { recursive: true, force: true });
  });

  async function startDev(args: string[]): Promise<string> {
    const child = spawn(process.execPath, [cli, ...args], { cwd: directory });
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
  assert.match(html, /&lt;preview&gt; &amp; icons/);
  assert.match(html, /<code>assets<\/code>/);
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
  assert.ok(html.includes(join('settings', 'icon source')));
  assert.ok(html.includes(join('src', 'generated', 'icons')));
  assert.match(html, /re-svg-icons/);
});

test('reports missing gallery config and invalid input directories before listening', async t => {
  const { directory } = await galleryFixture(t);
  const run = () => spawnSync(process.execPath, [cli, 'dev'], { cwd: directory, encoding: 'utf8', timeout: 5000 });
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
