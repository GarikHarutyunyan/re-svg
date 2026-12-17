import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { generateIconFont } from '../src/index.js';
import { readProjectConfig } from '../src/config/project-config.js';

const cli = join(__dirname, '../src/cli.js');
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';

function runCli(cwd: string, ...args: string[]) {
  const result = spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' });
  assert.ifError(result.error);
  return result;
}

test('CLI rejects public JSON before it could overwrite package.json', t => {
  const directory = mkdtempSync(join(tmpdir(), 're-svg-cli-collision-'));
  t.after(() => { rmSync(directory, { recursive: true, force: true }); });
  mkdirSync(join(directory, 'icons'));
  writeFileSync(join(directory, 'icons/check.svg'), svg);
  const original = '{"name":"my-app","private":true}';
  writeFileSync(join(directory, 'package.json'), original);
  writeFileSync(join(directory, 're-svg.config.json'), '{"assetTypes":["json"]}');
  const result = runCli(directory, '--input', 'icons', '--output', '.', '--name', 'package');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Unsupported assetTypes/);
  assert.equal(readFileSync(join(directory, 'package.json'), 'utf8'), original);
  assert.deepEqual(readdirSync(directory).sort(), ['icons', 'package.json', 're-svg.config.json']);
});

test('CLI warns when moving an existing font to a missing mapping and stays quiet on reuse', t => {
  const directory = mkdtempSync(join(tmpdir(), 're-svg-cli-warning-'));
  t.after(() => { rmSync(directory, { recursive: true, force: true }); });
  mkdirSync(join(directory, 'icons'));
  writeFileSync(join(directory, 'icons/zeta.svg'), svg);
  const flags = ['--input', 'icons', '--output', 'out', '--formats', 'woff'];
  const first = runCli(directory, ...flags);
  assert.equal(first.status, 0, first.stderr);
  assert.doesNotMatch(first.stderr, /may reassign/);
  writeFileSync(join(directory, 'icons/alpha.svg'), svg);
  flags.push('--codepoints-file', 'new.json');
  const moved = runCli(directory, ...flags);
  assert.equal(moved.status, 0, moved.stderr);
  assert.match(moved.stderr, /may reassign existing icons/);
  const again = runCli(directory, ...flags);
  assert.equal(again.status, 0, again.stderr);
  assert.doesNotMatch(again.stderr, /may reassign/);
});

test('CLI and API share default assets, CSS paths and glyph IDs without creating React files', async t => {
  const directory = mkdtempSync(join(tmpdir(), 're-svg-defaults-'));
  t.after(() => { rmSync(directory, { recursive: true, force: true }); });
  const inputDir = join(directory, 'icons');
  mkdirSync(inputDir);
  writeFileSync(join(inputDir, 'check.svg'), svg);

  const result = runCli(directory, '--input', './icons');
  assert.equal(result.status, 0, result.stderr);
  await generateIconFont({ inputDir, outputDir: join(directory, 'api') });

  for (const folder of ['src/generated/icons', 'api']) {
    const output = join(directory, folder);
    const formats = ['woff2'];
    const filenames = [...formats, 'css'].map(extension => { return 're-svg-icons.' + extension; });
    assert.deepEqual(readdirSync(output).sort(), ['.re-svg', ...filenames].sort());
    assert.deepEqual(JSON.parse(readFileSync(join(output, '.re-svg/re-svg-icons/codepoints.json'), 'utf8')), { check: 0xf101 });
    const css = readFileSync(join(output, 're-svg-icons.css'), 'utf8');

    for (const format of formats) {
      assert.ok(css.includes(`url("./re-svg-icons.${format}?`), css);
    }
  }

  assert.deepEqual(readdirSync(directory).sort(), ['api', 'icons', 'src']);

  const expanded = join(directory, 'expanded');
  await generateIconFont({
    inputDir, outputDir: expanded, fontTypes: ['woff2', 'woff', 'ttf'], assetTypes: ['css']
  });
  const extensions = ['css', 'ttf', 'woff', 'woff2'];
  assert.deepEqual(readdirSync(expanded).sort(), ['.re-svg', ...extensions.map(ext => { return 're-svg-icons.' + ext; })]);
});

test('CLI and API reject retired formats before creating outputs', async t => {
  const directory = mkdtempSync(join(tmpdir(), 're-svg-retired-'));
  t.after(() => { rmSync(directory, { recursive: true, force: true }); });
  const outputDir = join(directory, 'out');
  writeFileSync(join(directory, 'check.svg'), svg);

  for (const format of ['eot', 'svg']) {
    const result = runCli(directory, '--input', '.', '--output', 'out', '--formats', format);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Unsupported fontTypes.*woff2, woff, ttf/);
    await assert.rejects(generateIconFont({ inputDir: directory, outputDir, fontTypes: [format] }), /Unsupported fontTypes/);
  }

  for (const format of ['html', 'json', 'ts', 'scss', 'sass']) {
    await assert.rejects(generateIconFont({ inputDir: directory, outputDir, assetTypes: ['css', format] }), /Unsupported assetTypes.*css/);
  }

  assert.deepEqual(readdirSync(directory), ['check.svg']);
});

test('CLI flags use the working directory and override settings relative to a nested config', t => {
  const directory = mkdtempSync(join(tmpdir(), 're-svg-relative-'));
  t.after(() => { rmSync(directory, { recursive: true, force: true }); });
  const settings = join(directory, 'settings');
  mkdirSync(join(settings, 'icons'), { recursive: true });
  mkdirSync(join(directory, 'icons'));
  writeFileSync(join(settings, 'icons/base.svg'), svg);
  writeFileSync(join(directory, 'icons/check.svg'), svg);
  writeFileSync(join(settings, 'custom.json'), JSON.stringify({
    inputDir: './icons', outputDir: './assets', name: 'saved', fontsUrl: '/saved',
    fontTypes: ['woff'], assetTypes: [], react: { componentPath: './Icon.jsx' }
  }));

  const run = (...flags: string[]) => {
    const result = runCli(directory, '--config', './settings/custom.json', ...flags);
    assert.equal(result.status, 0, result.stderr);
  };

  run();
  assert.deepEqual(JSON.parse(readFileSync(join(settings, 'assets/.re-svg/saved/codepoints.json'), 'utf8')), { base: 0xf101 });
  assert.match(readFileSync(join(settings, 'assets/saved.css'), 'utf8'), /url\("\/saved\/saved\.woff\?/);
  assert.match(readFileSync(join(settings, 'Icon.jsx'), 'utf8'), /export const Icon =/);

  run('--input', './icons', '--output', './assets', '--name', 'custom', '--formats', 'woff2, ttf',
    '--fonts-url', '', '--react-component', './Local.tsx', '--react-component-name', 'Local');
  const output = join(directory, 'assets');
  assert.deepEqual(readdirSync(output).sort(), [
    '.re-svg', 'custom.css', 'custom.icon-data.ts', 'custom.ttf', 'custom.woff2'
  ]);
  assert.deepEqual(JSON.parse(readFileSync(join(output, '.re-svg/custom/codepoints.json'), 'utf8')), { check: 0xf101 });
  assert.match(readFileSync(join(output, 'custom.css'), 'utf8'), /url\("\.\/custom\.woff2\?/);
  assert.match(readFileSync(join(directory, 'Local.tsx'), 'utf8'), /export const Local =/);
});

test('config normalizes paths and requires nested React settings', async t => {
  const directory = mkdtempSync(join(tmpdir(), 're-svg-config-'));
  t.after(() => { return rmSync(directory, { recursive: true, force: true }); });
  const path = join(directory, 'config.json');
  writeFileSync(path, JSON.stringify({
    inputDir: './icons',
    codepointsFile: './glyphs.json',
    react: { componentPath: './components/Icon.tsx', componentName: 'AppIcon' }
  }));

  assert.deepEqual(await readProjectConfig(path), {
    inputDir: join(directory, 'icons'),
    codepointsFile: join(directory, 'glyphs.json'),
    reactComponent: join(directory, 'components/Icon.tsx'),
    reactComponentName: 'AppIcon'
  });
  for (const key of ['reactComponent', 'reactComponentName']) {
    writeFileSync(path, JSON.stringify({ [key]: 'Icon' }));
    await assert.rejects(readProjectConfig(path), /Unknown setting/);
  }

  writeFileSync(path, '{"react":{"componentPath":false}}');
  await assert.rejects(readProjectConfig(path), /react\.componentPath must be a non-empty path/);
});

test('temporary asset overrides cannot scaffold at the permanent path', t => {
  const directory = mkdtempSync(join(tmpdir(), 're-svg-config-override-'));
  t.after(() => { return rmSync(directory, { recursive: true, force: true }); });
  mkdirSync(join(directory, 'icons'));
  writeFileSync(join(directory, 'icons/check.svg'), svg);
  writeFileSync(join(directory, 're-svg.config.json'), JSON.stringify({
    inputDir: './icons',
    outputDir: './generated',
    fontTypes: ['woff2'],
    react: { componentPath: './components/Icon.tsx' }
  }));
  const component = join(directory, 'components/Icon.tsx');

  for (const flags of [['--output', './one-off'], ['--name', 'preview']]) {
    const result = runCli(directory, ...flags);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /pass --react-component/);
    assert.equal(existsSync(component), false);
  }

  const isolated = runCli(directory, '--output', './one-off', '--react-component', './preview/Icon.tsx');
  assert.equal(isolated.status, 0, isolated.stderr);
  assert.match(readFileSync(join(directory, 'preview/Icon.tsx'), 'utf8'), /\.\.\/one-off\/re-svg-icons\.css/);
  assert.equal(existsSync(component), false);

  const normal = runCli(directory, '--output', './generated');
  assert.equal(normal.status, 0, normal.stderr);
  const source = readFileSync(component, 'utf8');
  assert.match(source, /\.\.\/generated\/re-svg-icons\.css/);

  const rerun = runCli(directory, '--output', './one-off');
  assert.equal(rerun.status, 0, rerun.stderr);
  assert.equal(readFileSync(component, 'utf8'), source);
});

test('isolates a temporary font name from the configured mapping', t => {
  const directory = mkdtempSync(join(tmpdir(), 're-svg-config-mapping-'));
  t.after(() => { return rmSync(directory, { recursive: true, force: true }); });
  mkdirSync(join(directory, 'icons'));
  mkdirSync(join(directory, 'generated'));
  writeFileSync(join(directory, 'icons/check.svg'), svg);
  writeFileSync(join(directory, 'slots.json'), '{"check":61699}');
  writeFileSync(join(directory, 're-svg.config.json'), JSON.stringify({
    inputDir: './icons',
    outputDir: './generated',
    name: 'primary',
    codepointsFile: './slots.json',
    assetTypes: [],
    fontTypes: ['woff2']
  }));

  function run(...args: string[]) {
    const result = runCli(directory, ...args);
    assert.equal(result.status, 0, result.stderr);
  }

  run('--name', 'preview');
  assert.deepEqual(JSON.parse(readFileSync(join(directory, 'slots.json'), 'utf8')), { check: 0xf103 });
  assert.deepEqual(JSON.parse(readFileSync(join(directory, 'generated/.re-svg/preview/codepoints.json'), 'utf8')), { check: 0xf101 });

  run('--name', 'another-preview', '--codepoints-file', './preview-slots.json');
  assert.equal(existsSync(join(directory, 'preview-slots.json')), true);
  assert.equal(existsSync(join(directory, 'generated/.re-svg/another-preview/codepoints.json')), false);

  run();
  assert.deepEqual(JSON.parse(readFileSync(join(directory, 'slots.json'), 'utf8')), { check: 0xf103 });
  assert.deepEqual(JSON.parse(readFileSync(join(directory, 'generated/.re-svg/primary/gallery.json'), 'utf8')).codepoints, { check: 0xf103 });
});
