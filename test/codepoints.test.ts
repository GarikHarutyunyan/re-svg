import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { assignCodepoints, readCodepoints, saveCodepoints, withCodepointLock } from '../src/codepoints.js';
import { generateIconFont } from '../src/index.js';

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';

async function temporaryDirectory(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), 're-svg-codepoints-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

test('assigns unused slots and excludes reserved slots from the active map', () => {
  const history = new Map([['check', 0xf101], ['removed', 0xf102]]);
  const { active, saved } = assignCodepoints(['arrow-left', 'check'], history);
  assert.deepEqual(active, { 'arrow-left': 0xf103, check: 0xf101 });
  assert.equal(saved.get('removed'), 0xf102);
  assert.equal(history.has('arrow-left'), false);
  assert.equal(assignCodepoints(['removed'], saved).active.removed, 0xf102);
});

test('writes and replaces mappings and validates duplicate or invalid codepoints', async t => {
  const directory = await temporaryDirectory(t);
  const path = join(directory, 'codepoints.json');
  assert.equal(await readCodepoints(path), undefined);
  await saveCodepoints(path, new Map([['check', 0xf101]]));
  await saveCodepoints(path, new Map([['check', 0xf101], ['plus', 0xf102]]));
  assert.deepEqual(await readCodepoints(path), new Map([['check', 0xf101], ['plus', 0xf102]]));
  assert.deepEqual(await readdir(directory), ['codepoints.json']);

  for (const invalid of ['{', '{"a":61697,"b":61697}', '{"a":55296}', '{"a":"61697"}']) {
    await writeFile(path, invalid);
    await assert.rejects(readCodepoints(path), /Invalid codepoint mapping/);
  }
});

test('locks a mapping during generation and releases it even when the operation fails', async t => {
  const path = join(await temporaryDirectory(t), 'nested', 'codepoints.json');
  const error = new Error('generation failed');
  await assert.rejects(withCodepointLock(path, async () => {
    await assert.rejects(withCodepointLock(path, async () => undefined), /mapping is locked/);
    throw error;
  }), error);
  assert.equal(await withCodepointLock(path, async () => 'recovered'), 'recovered');
});

test('keeps codepoints stable across edits, removals, renames, and restoration', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const codepointsFile = join(directory, 'config', 'slots.json');
  const reactComponent = join(directory, 'Icon.tsx');
  const manifest = join(outputDir, 'app-icons.json');
  await mkdir(inputDir);
  await mkdir(outputDir);
  // A project upgrading from the previous release may have only the generated JSON.
  await writeFile(manifest, '{"check":61699}');
  await writeFile(join(inputDir, 'check.svg'), svg);

  const config = { inputDir, outputDir, name: 'app-icons', fontTypes: ['woff2'], codepointsFile, reactComponent };
  const generate = async () => {
    await generateIconFont(config);
    return JSON.parse(await readFile(manifest, 'utf8'));
  };

  assert.deepEqual(await generate(), { check: 0xf103 });
  await writeFile(join(inputDir, 'arrow-left.svg'), svg);
  assert.deepEqual(await generate(), { 'arrow-left': 0xf101, check: 0xf103 });

  await unlink(join(inputDir, 'check.svg'));
  await writeFile(join(inputDir, 'check-new.svg'), svg);
  assert.deepEqual(await generate(), { 'arrow-left': 0xf101, 'check-new': 0xf102 });
  assert.doesNotMatch(await readFile(join(outputDir, 'app-icons.css'), 'utf8'), /\.icon-check::before/);
  assert.doesNotMatch(await readFile(join(outputDir, 'app-icons.icon-data.ts'), 'utf8'), /"Check":/);
  assert.equal((await readCodepoints(codepointsFile))?.get('check'), 0xf103);

  await writeFile(join(inputDir, 'check.svg'), svg);
  assert.deepEqual(await generate(), { 'arrow-left': 0xf101, check: 0xf103, 'check-new': 0xf102 });
  assert.equal((await readFile(join(outputDir, 'app-icons.woff2'))).toString('ascii', 0, 4), 'wOF2');
});

test('a corrupt history leaves the existing outputs untouched', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const name = 'app-icons';
  await mkdir(inputDir);
  await writeFile(join(inputDir, 'check.svg'), svg);
  await generateIconFont({ inputDir, outputDir, name, fontTypes: ['woff2'] });
  const fontPath = join(outputDir, 'app-icons.woff2');
  const before = await readFile(fontPath);
  await writeFile(join(outputDir, 'app-icons.codepoints.json'), 'invalid');
  await assert.rejects(generateIconFont({ inputDir, outputDir, name, fontTypes: ['woff2'] }), /Invalid codepoint mapping/);
  assert.deepEqual(await readFile(fontPath), before);
});

test('clears active assets when the last SVG is removed and restores its reserved slot', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const reactComponent = join(directory, 'Icon.tsx');
  const source = join(inputDir, 'check.svg');
  const config = { inputDir, outputDir, name: 'app-icons', fontTypes: ['woff2'], reactComponent };
  const output = (extension: string) => join(outputDir, `app-icons.${extension}`);
  await mkdir(inputDir);
  await assert.rejects(generateIconFont(config), /No SVGs found/);
  await writeFile(source, svg);
  await generateIconFont(config);
  const wrapper = await readFile(reactComponent, 'utf8');
  const history = await readFile(output('codepoints.json'), 'utf8');

  await unlink(source);
  await generateIconFont(config);
  assert.deepEqual(JSON.parse(await readFile(output('json'), 'utf8')), {});
  assert.equal(await readFile(output('css'), 'utf8'), '');
  assert.match(await readFile(output('icon-data.ts'), 'utf8'), /export const codepoints = \{\};/);
  assert.equal(await readFile(reactComponent, 'utf8'), wrapper);
  assert.equal(await readFile(output('codepoints.json'), 'utf8'), history);
  await assert.rejects(readFile(output('woff2')), { code: 'ENOENT' });
  await assert.rejects(readFile(output('html')), { code: 'ENOENT' });

  await writeFile(source, svg);
  await generateIconFont(config);
  assert.deepEqual(JSON.parse(await readFile(output('json'), 'utf8')), { check: 0xf101 });
  assert.equal((await readFile(output('woff2'))).toString('ascii', 0, 4), 'wOF2');
});

test('keeps the generated TypeScript and Sass interfaces for an empty icon set', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const name = 'app-icons';
  const config = { inputDir, outputDir, name, fontTypes: ['woff2'], assetTypes: ['ts', 'scss', 'sass'] };
  const source = join(inputDir, 'check.svg');
  const readAsset = (extension: string) => readFile(join(outputDir, `${name}.${extension}`), 'utf8');

  await mkdir(inputDir);
  await writeFile(source, svg);
  await generateIconFont(config);
  const exportsBefore = [...(await readAsset('ts')).matchAll(/^export (?:type|enum|const) (\w+)/gm)].map(match => match[1]);
  assert.deepEqual(exportsBefore, ['AppIconsId', 'AppIconsKey', 'AppIcons', 'APP_ICONS_CODEPOINTS']);

  await unlink(source);
  await generateIconFont(config);
  const emptyModule = await readAsset('ts');
  assert.deepEqual([...emptyModule.matchAll(/^export (?:type|enum|const) (\w+)/gm)].map(match => match[1]), exportsBefore);
  assert.match(emptyModule, /export type AppIconsId = never;/);
  assert.match(emptyModule, /export type AppIconsKey = never;/);
  assert.match(emptyModule, /export enum AppIcons \{\}/);
  assert.match(emptyModule, /APP_ICONS_CODEPOINTS: \{ \[key in AppIcons\]: string \} = \{\};/);
  const consumer = join(directory, 'consumer.ts');
  await writeFile(consumer, [
    "import { AppIcons, APP_ICONS_CODEPOINTS, type AppIconsId, type AppIconsKey } from './output/app-icons';",
    'export const values = [AppIcons, APP_ICONS_CODEPOINTS];',
    'export type Names = AppIconsId | AppIconsKey;'
  ].join('\n'));
  execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '--noEmit', '--strict', consumer], {
    cwd: directory,
    stdio: 'inherit'
  });
  assert.equal(await readAsset('scss'), '$app-icons-font: "app-icons";\n$app-icons-map: ();\n');
  assert.equal(await readAsset('sass'), '$app-icons-font: "app-icons"\n$app-icons-map: ()\n');
});

test('clears old output formats when the last icon is removed and settings change', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const name = 'app-icons';
  const config = { inputDir, outputDir, name, fontTypes: ['woff2'], assetTypes: ['json', 'html'] };
  const source = join(inputDir, 'check.svg');
  const output = (extension: string) => join(outputDir, `${name}.${extension}`);
  await mkdir(inputDir);
  await writeFile(source, svg);
  await generateIconFont(config);
  const history = await readFile(output('codepoints.json'), 'utf8');
  const unrelated = join(outputDir, 'another-font.woff2');
  await writeFile(unrelated, 'other font');

  await unlink(source);
  await generateIconFont({ ...config, fontTypes: ['ttf'], assetTypes: ['css'] });
  assert.deepEqual(JSON.parse(await readFile(output('json'), 'utf8')), {});
  assert.equal(await readFile(output('css'), 'utf8'), '');
  assert.equal(await readFile(output('codepoints.json'), 'utf8'), history);
  await assert.rejects(readFile(output('woff2')), { code: 'ENOENT' });
  await assert.rejects(readFile(output('ttf')), { code: 'ENOENT' });
  await assert.rejects(readFile(output('html')), { code: 'ENOENT' });
  assert.equal(await readFile(unrelated, 'utf8'), 'other font');
});
