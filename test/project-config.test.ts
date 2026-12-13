import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { readProjectConfig } from '../src/project-config.js';

const cli = join(__dirname, '../src/cli.js');
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';

test('config normalizes paths and gives nested React options precedence', async t => {
  const directory = mkdtempSync(join(tmpdir(), 're-svg-config-'));
  t.after(() => { return rmSync(directory, { recursive: true, force: true }); });
  const path = join(directory, 'config.json');
  writeFileSync(path, JSON.stringify({
    inputDir: './icons',
    codepointsFile: './glyphs.json',
    reactComponent: './old/Icon.tsx',
    reactComponentName: 'OldIcon',
    react: { componentPath: './components/Icon.tsx', componentName: 'AppIcon' }
  }));

  assert.deepEqual(await readProjectConfig(path), {
    inputDir: join(directory, 'icons'),
    codepointsFile: join(directory, 'glyphs.json'),
    reactComponent: join(directory, 'components/Icon.tsx'),
    reactComponentName: 'AppIcon'
  });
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

  function run(...args: string[]) {
    const result = spawnSync(process.execPath, [cli, ...args], { cwd: directory, encoding: 'utf8' });
    assert.ifError(result.error);
    return result;
  }

  for (const flags of [['--output', './one-off'], ['--name', 'preview']]) {
    const result = run(...flags);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /pass --react-component/);
    assert.equal(existsSync(component), false);
  }

  const isolated = run('--output', './one-off', '--react-component', './preview/Icon.tsx');
  assert.equal(isolated.status, 0, isolated.stderr);
  assert.match(readFileSync(join(directory, 'preview/Icon.tsx'), 'utf8'), /\.\.\/one-off\/re-svg-icons\.css/);
  assert.equal(existsSync(component), false);

  const normal = run('--output', './generated');
  assert.equal(normal.status, 0, normal.stderr);
  const source = readFileSync(component, 'utf8');
  assert.match(source, /\.\.\/generated\/re-svg-icons\.css/);

  const rerun = run('--output', './one-off');
  assert.equal(rerun.status, 0, rerun.stderr);
  assert.equal(readFileSync(component, 'utf8'), source);
});

test('isolates a temporary font name from the configured legacy mapping', t => {
  const directory = mkdtempSync(join(tmpdir(), 're-svg-config-mapping-'));
  t.after(() => { return rmSync(directory, { recursive: true, force: true }); });
  mkdirSync(join(directory, 'icons'));
  mkdirSync(join(directory, 'generated'));
  writeFileSync(join(directory, 'icons/check.svg'), svg);
  writeFileSync(join(directory, 'generated/primary.json'), '{"check":61699}');
  writeFileSync(join(directory, 're-svg.config.json'), JSON.stringify({
    inputDir: './icons',
    outputDir: './generated',
    name: 'primary',
    codepointsFile: './slots.json',
    fontTypes: ['woff2']
  }));

  function run(...args: string[]) {
    const result = spawnSync(process.execPath, [cli, ...args], { cwd: directory, encoding: 'utf8' });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
  }

  run('--name', 'preview');
  assert.equal(existsSync(join(directory, 'slots.json')), false);
  assert.deepEqual(JSON.parse(readFileSync(join(directory, 'generated/.re-svg/preview/codepoints.json'), 'utf8')), { check: 0xf101 });

  run('--name', 'another-preview', '--codepoints-file', './preview-slots.json');
  assert.equal(existsSync(join(directory, 'preview-slots.json')), true);
  assert.equal(existsSync(join(directory, 'generated/.re-svg/another-preview/codepoints.json')), false);

  run();
  assert.deepEqual(JSON.parse(readFileSync(join(directory, 'slots.json'), 'utf8')), { check: 0xf103 });
  assert.deepEqual(JSON.parse(readFileSync(join(directory, 'generated/primary.json'), 'utf8')), { check: 0xf103 });
});
