import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { chromium, type Page } from 'playwright-core';

const npm = process.env.npm_execpath;
assert.ok(npm, 'Run with npm run test:react');
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 12L22 2V22Z"/></svg>';

function run(cwd: string, ...args: string[]) {
  execFileSync(process.execPath, args, { cwd, stdio: 'inherit', timeout: 120000 });
}

async function withServer(cwd: string, args: string[], visit: (url: string) => Promise<void>) {
  const child = spawn(process.execPath, args, { cwd, stdio: ['ignore', 'pipe', 'inherit'] });
  const closed = once(child, 'close');
  const lines = createInterface({ input: child.stdout });

  try {
    const [line] = await Promise.race([
      once(lines, 'line', { signal: AbortSignal.timeout(20000) }),
      closed.then(() => { throw new Error('Server exited before startup'); })
    ]);
    const url = String(line).match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
    assert.ok(url, String(line));
    await visit(url);
  } finally {
    lines.close();
    child.kill();
    await closed;
  }
}

async function render(cwd: string, page: Page, ext: string, names: string[]) {
  const icons = names.map(name => { return `<Icon iconName={IconName.${name}} />`; });
  writeFileSync(join(cwd, 'src/main.' + ext), `
    import * as React from 'react';
    import { createRoot } from 'react-dom/client';
    import { Icon, IconName } from './components/Icon';
    createRoot(document.body).render(<>${icons.join('')}</>);
  `);

  if (ext === 'tsx') {
    // An unused @ts-expect-error fails compilation if the wrapper accepts arbitrary strings.
    writeFileSync(join(cwd, 'src/stale.tsx'), `
      import { Icon } from './components/Icon';
      // @ts-expect-error This name is absent from the generated set.
      const stale = <Icon iconName="removed-icon" />;
    `);
    run(cwd, 'node_modules/typescript/bin/tsc', '--noEmit', '--strict', '--jsx', 'react-jsx',
      '--module', 'esnext', '--moduleResolution', 'bundler', '--target', 'es2022',
      '--types', 'vite/client', 'src/main.tsx', 'src/stale.tsx');
  }

  const output = join(cwd, 'src/generated/icons');
  const assets = readdirSync(output).filter(file => { return /\.(css|woff2?|ttf)$/.test(file); });
  assert.deepEqual(assets.sort(), ['re-svg-icons.css', 're-svg-icons.woff2']);
  assert.equal(readFileSync(join(output, 're-svg-icons.woff2')).toString('ascii', 0, 4), 'wOF2');
  run(cwd, 'node_modules/vite/bin/vite.js', 'build');
  const preview = `
    import { preview } from 'vite';
    const server = await preview({ logLevel: 'silent', preview: { host: '127.0.0.1', port: 0 } });
    console.log('http://127.0.0.1:' + server.httpServer.address().port + '/');
  `;
  await withServer(cwd, ['--input-type=module', '-e', preview], async url => {
    await page.goto(url);
    await page.locator('span').nth(names.length - 1).waitFor();
    await page.evaluate(async () => { await document.fonts.ready; });
    // Check actual glyph usage so a fallback font cannot pass the rendering check.
    const session = await page.context().newCDPSession(page);
    await session.send('DOM.enable');
    await session.send('CSS.enable');
    const { root } = await session.send('DOM.getDocument');
    const { nodeIds } = await session.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: 'span' });
    assert.equal(nodeIds.length, names.length);
    for (const nodeId of nodeIds) {
      const { fonts } = await session.send('CSS.getPlatformFontsForNode', { nodeId });
      assert.ok(fonts.some(font => { return font.isCustomFont && font.glyphCount === 1; }), JSON.stringify(fonts));
    }
    await session.detach();
  });
  return page.locator('span').allTextContents();
}

test('packed React quickstart', async t => {
  const root = mkdtempSync(join(tmpdir(), 're-svg-react-'));
  t.after(() => { rmSync(root, { recursive: true, force: true, maxRetries: 5 }); });
  let archive = process.argv[2];
  if (!archive) {
    run(process.cwd(), npm, 'pack', '--silent', '--ignore-scripts', '--pack-destination', root);
    const files = readdirSync(root).filter(file => { return file.endsWith('.tgz'); });
    assert.equal(files.length, 1);
    archive = join(root, files[0]);
  }
  archive = resolve(archive);
  assert.match(archive, /\.tgz$/);
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(async () => { await browser.close(); });
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));

  for (const ext of ['jsx', 'tsx']) {
    await t.test(ext, async () => {
      const cwd = join(root, ext);
      mkdirSync(join(cwd, 'icons'), { recursive: true });
      writeFileSync(join(cwd, 'package.json'), '{"name":"consumer","private":true,"type":"module"}');
      const packages = ['react', 'react-dom', 'vite'];
      if (ext === 'tsx') {
        packages.push('typescript', '@types/react', '@types/react-dom');
      }
      const versions = packages.map(name => { return name + '@' + lock.packages['node_modules/' + name].version; });
      run(cwd, npm, 'install', '--ignore-scripts', '--no-audit', '--no-fund', archive, ...versions);
      writeFileSync(join(cwd, 'index.html'), `<!doctype html><body><script type="module" src="/src/main.${ext}"></script></body>`);
      writeFileSync(join(cwd, 'icons/arrow-left.svg'), svg);
      writeFileSync(join(cwd, 're-svg.config.json'), JSON.stringify({
        inputDir: './icons', outputDir: './src/generated/icons', react: { componentPath: './src/components/Icon.' + ext }
      }));
      const manifest = JSON.parse(readFileSync(join(cwd, 'node_modules/re-svg-pack/package.json'), 'utf8'));
      const cli = join('node_modules/re-svg-pack', manifest.bin['icon-gen']);
      run(cwd, cli);
      const page = await browser.newPage();
      const [original] = await render(cwd, page, ext, ['ArrowLeft']);
      await withServer(cwd, [cli, 'dev'], async url => {
        await page.goto(url);
        await page.locator('input[type=file]').setInputFiles({
          name: 'arrow-right.svg', mimeType: 'image/svg+xml',
          buffer: Buffer.from(svg.replace('M2 12L22 2', 'M22 12L2 2'))
        });
        await page.getByRole('button', { name: 'Import SVGs' }).click();
        await page.getByTitle('Copy arrow-right').waitFor();
      });
      const [left, right] = await render(cwd, page, ext, ['ArrowLeft', 'ArrowRight']);
      assert.equal(left, original);
      assert.notEqual(right, left);
      await page.close();
    });
  }
});
