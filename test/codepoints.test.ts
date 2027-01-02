import assert from 'node:assert/strict';
import { link, lstat, mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import { assignCodepoints, parseCodepoints } from '../src/generator/codepoints.js';
import { withFileLock } from '../src/filesystem/project-write.js';
import { readFileIfPresent } from '../src/generator/generated-assets.js';
import { warningForMissingMapping } from '../src/generator/font-state.js';
import { generateIconFont } from '../src/index.js';

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';

async function readCodepoints(path: string) {
  return parseCodepoints(path, await readFileIfPresent(path));
}

async function temporaryDirectory(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), 're-svg-codepoints-'));
  t.after(() => { return rm(directory, { recursive: true, force: true }); });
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

test('reads mappings and validates duplicate or invalid codepoints', async t => {
  const directory = await temporaryDirectory(t);
  const path = join(directory, 'codepoints.json');
  assert.equal(await readCodepoints(path), undefined);
  await writeFile(path, JSON.stringify({ check: 0xf101, plus: 0xf102 }));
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
  await assert.rejects(withFileLock(path, 'Codepoint mapping', async () => {
    await assert.rejects(withFileLock(path, 'Codepoint mapping', async () => { return undefined; }), /mapping is locked/);
    throw error;
  }), error);
  assert.equal(await withFileLock(path, 'Codepoint mapping', async () => { return 'recovered'; }), 'recovered');
});

test('keeps codepoints stable across edits, removals, renames, and restoration', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const codepointsFile = join(directory, 'config', 'slots.json');
  const reactComponent = join(directory, 'Icon.tsx');
  const manifest = join(outputDir, '.re-svg/app-icons/gallery.json');
  await mkdir(inputDir);
  await mkdir(outputDir);
  await mkdir(join(directory, 'config'));
  await writeFile(codepointsFile, '{"check":61699}');
  await writeFile(join(inputDir, 'check.svg'), svg);

  const config = { inputDir, outputDir, name: 'app-icons', fontTypes: ['woff2'], codepointsFile, reactComponent };

  const generate = async () => {
    await generateIconFont(config);
    return JSON.parse(await readFile(manifest, 'utf8')).codepoints;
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
  await writeFile(join(outputDir, '.re-svg', 'app-icons', 'codepoints.json'), 'invalid');
  await assert.rejects(generateIconFont({ inputDir, outputDir, name, fontTypes: ['woff2'] }), /Invalid codepoint mapping/);
  assert.deepEqual(await readFile(fontPath), before);
});

test('clears active assets when the last SVG is removed and restores its reserved slot', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const reactComponent = join(directory, 'Icon.tsx');
  const source = join(inputDir, 'check.svg');
  const config = { inputDir, outputDir, name: 'app-icons', fontTypes: ['woff2'], reactComponent, assetTypes: [] };

  const output = (extension: string) => { return join(outputDir, `app-icons.${extension}`); };

  await mkdir(inputDir);
  await assert.rejects(generateIconFont(config), /No SVGs found/);
  await writeFile(source, svg);
  await generateIconFont(config);
  const wrapper = await readFile(reactComponent, 'utf8');
  const history = await readFile(join(outputDir, '.re-svg', 'app-icons', 'codepoints.json'), 'utf8');

  await unlink(source);
  await generateIconFont(config);
  assert.deepEqual(JSON.parse(await readFile(join(outputDir, '.re-svg/app-icons/gallery.json'), 'utf8')).codepoints, {});
  assert.equal(await readFile(output('css'), 'utf8'), '');
  assert.match(await readFile(output('icon-data.ts'), 'utf8'), /export const codepoints = \{\};/);
  assert.equal(await readFile(reactComponent, 'utf8'), wrapper);
  assert.equal(await readFile(join(outputDir, '.re-svg', 'app-icons', 'codepoints.json'), 'utf8'), history);
  await assert.rejects(readFile(output('woff2')), { code: 'ENOENT' });
  await assert.rejects(readFile(output('html')), { code: 'ENOENT' });

  await writeFile(source, svg);
  await generateIconFont(config);
  assert.deepEqual(JSON.parse(await readFile(join(outputDir, '.re-svg/app-icons/gallery.json'), 'utf8')).codepoints, { check: 0xf101 });
  assert.equal((await readFile(output('woff2'))).toString('ascii', 0, 4), 'wOF2');
});

test('generation and empty cleanup preserve user files with the same basename', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'out');
  const config = { inputDir, outputDir, name: 'icons' };
  await mkdir(inputDir);
  await mkdir(outputDir);
  const path = join(inputDir, 'check.svg');
  await writeFile(path, svg);
  const userExtensions = ['eot', 'svg', 'html', 'ts', 'scss', 'sass', 'json'];

  for (const ext of userExtensions) {
    await writeFile(join(outputDir, 'icons.' + ext), 'preserve');
  }

  await generateIconFont(config);
  await unlink(path);
  await generateIconFont(config);

  for (const ext of userExtensions) {
    assert.equal(await readFile(join(outputDir, 'icons.' + ext), 'utf8'), 'preserve');
  }
});

test('clears old output formats when the last icon is removed and settings change', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const name = 'app-icons';
  const config = { inputDir, outputDir, name, fontTypes: ['woff2'], assetTypes: [] };
  const source = join(inputDir, 'check.svg');

  const output = (extension: string) => { return join(outputDir, `${name}.${extension}`); };

  await mkdir(inputDir);
  await writeFile(source, svg);
  await generateIconFont(config);
  const history = await readFile(join(outputDir, '.re-svg', 'app-icons', 'codepoints.json'), 'utf8');
  const unrelated = join(outputDir, 'another-font.woff2');
  await writeFile(unrelated, 'other font');

  await unlink(source);
  await generateIconFont({ ...config, fontTypes: ['ttf'], assetTypes: ['css'] });
  assert.equal(await readFile(output('css'), 'utf8'), '');
  assert.equal(await readFile(join(outputDir, '.re-svg', 'app-icons', 'codepoints.json'), 'utf8'), history);
  await assert.rejects(readFile(output('woff2')), { code: 'ENOENT' });
  await assert.rejects(readFile(output('ttf')), { code: 'ENOENT' });
  await assert.rejects(readFile(output('html')), { code: 'ENOENT' });
  assert.equal(await readFile(unrelated, 'utf8'), 'other font');
});

test('empty generation preserves same-name user files and edited generated files', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const source = join(inputDir, 'check.svg');
  const config = { inputDir, outputDir, name: 'app-icons', fontTypes: ['woff2', 'woff'], assetTypes: [] };

  const output = (extension: string) => { return join(outputDir, `app-icons.${extension}`); };

  const appFiles = new Map([
    ['ts', 'export const settings = { ownedBy: "the app" };'],
    ['svg', '<svg xmlns="http://www.w3.org/2000/svg"><title>App logo</title></svg>'],
    ['css', 'body { color: red; }']
  ]);
  await mkdir(inputDir);
  await mkdir(outputDir);
  await writeFile(source, svg);
  for (const [extension, content] of appFiles) { await writeFile(output(extension), content); }
  await generateIconFont(config);
  appFiles.set('woff', 'modified');
  await writeFile(output('woff'), 'modified');

  await unlink(source);
  await generateIconFont({ ...config, fontTypes: ['ttf'], assetTypes: ['css'] });
  for (const [extension, content] of appFiles) { assert.equal(await readFile(output(extension), 'utf8'), content); }
  await assert.rejects(readFile(output('woff2')), { code: 'ENOENT' });
});

test('clears previously generated React data when React settings are removed', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const config = { inputDir, outputDir, name: 'app-icons', fontTypes: ['woff2'], assetTypes: [] };
  const source = join(inputDir, 'check.svg');
  const tsComponent = join(directory, 'Icon.tsx');
  const jsComponent = join(directory, 'Icon.jsx');
  await mkdir(inputDir);
  await writeFile(source, svg);
  await generateIconFont({ ...config, reactComponent: tsComponent });
  await generateIconFont({ ...config, reactComponent: jsComponent });
  const wrapper = await readFile(tsComponent, 'utf8') + '// My edited component\n';
  const jsWrapper = await readFile(jsComponent, 'utf8');
  await writeFile(tsComponent, wrapper);
  const historyPath = join(outputDir, '.re-svg', 'app-icons', 'codepoints.json');
  const history = await readFile(historyPath, 'utf8');

  await unlink(source);
  await generateIconFont(config);
  const tsData = await readFile(join(outputDir, 'app-icons.icon-data.ts'), 'utf8');
  const jsData = await readFile(join(outputDir, 'app-icons.icon-data.js'), 'utf8');
  assert.match(tsData, /export const IconName = Object\.freeze\(\{\} as const\);/);
  assert.match(jsData, /export const IconName = Object\.freeze\(\{\}\);/);
  for (const data of [tsData, jsData]) { assert.match(data, /export const codepoints = \{\};/); }
  assert.equal(await readFile(tsComponent, 'utf8'), wrapper);
  assert.equal(await readFile(jsComponent, 'utf8'), jsWrapper);
  assert.equal(await readFile(historyPath, 'utf8'), history);
});

test('preserves all unrecorded files even if they look like generated React data', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const config = { inputDir, outputDir, name: 'app-icons', fontTypes: ['woff2'] };
  const source = join(inputDir, 'check.svg');
  const dataFile = join(outputDir, 'app-icons.icon-data.ts');
  const userFile = join(outputDir, 'app-icons.icon-data.js');
  const userData = 'export const appData = {};\n';
  await mkdir(inputDir);
  await writeFile(source, svg);
  await generateIconFont({ ...config, reactComponent: join(directory, 'Icon.tsx') });
  const original = await readFile(dataFile, 'utf8');
  await unlink(join(outputDir, '.re-svg', 'app-icons', 'assets.json'));
  await writeFile(userFile, userData);

  await unlink(source);
  await generateIconFont(config);
  assert.equal(await readFile(dataFile, 'utf8'), original);
  assert.equal(await readFile(userFile, 'utf8'), userData);
});

test('rejects an invalid inventory before writing output assets', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const config = { inputDir, outputDir, name: 'app-icons', fontTypes: ['woff2'] };
  await mkdir(inputDir);
  await mkdir(join(outputDir, '.re-svg', 'app-icons'), { recursive: true });
  await writeFile(join(inputDir, 'check.svg'), svg);
  await writeFile(join(outputDir, '.re-svg', 'app-icons', 'assets.json'), '{"myApp":"settings"}');

  await assert.rejects(generateIconFont(config), /Invalid generated asset inventory/);
  assert.deepEqual(await readdir(outputDir), ['.re-svg']);
  assert.deepEqual(await readdir(join(outputDir, '.re-svg', 'app-icons')), ['assets.json']);
});

test('a blocked destination prevents publication of earlier assets and mappings', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const config = { inputDir, outputDir, name: 'app-icons', fontTypes: ['woff2'], assetTypes: ['css'] };
  const source = join(inputDir, 'check.svg');
  const font = join(outputDir, 'app-icons.woff2');
  await mkdir(inputDir);
  await mkdir(join(outputDir, 'app-icons.css'), { recursive: true });
  await writeFile(source, svg);

  await assert.rejects(generateIconFont(config), /Refusing to overwrite.*app-icons\.css/);
  await assert.rejects(readFile(font), { code: 'ENOENT' });
  assert.deepEqual(await readdir(outputDir), ['.re-svg', 'app-icons.css']);
  assert.deepEqual(await readdir(join(outputDir, '.re-svg', 'app-icons')), []);
});

test('an edited generated file blocks the whole batch before the mapping changes', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'out');
  const config = { inputDir, outputDir, name: 'demo', fontTypes: ['woff'], assetTypes: ['css'], reactComponent: join(directory, 'Icon.tsx') };
  await mkdir(inputDir);
  await writeFile(join(inputDir, 'one.svg'), svg);
  await generateIconFont(config);
  const data = join(outputDir, 'demo.icon-data.ts');
  await writeFile(data, '// managed by the app');
  const files = ['demo.woff', 'demo.css', '.re-svg/demo/codepoints.json', '.re-svg/demo/assets.json', '.re-svg/demo/gallery.json'];
  const snapshot = () => { return Promise.all(files.map(file => { return readFile(join(outputDir, file)); })); };
  const before = await snapshot();
  await writeFile(join(inputDir, 'two.svg'), svg);
  await assert.rejects(generateIconFont(config), /Refusing to overwrite.*demo\.icon-data\.ts/);
  assert.deepEqual(await snapshot(), before);
  assert.equal(await readFile(data, 'utf8'), '// managed by the app');
});

test('does not import or overwrite app-owned JSON when JSON output is disabled', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const config = { inputDir, outputDir, name: 'app-icons', fontTypes: ['woff2'], assetTypes: ['css'] };
  const manifest = join(outputDir, 'app-icons.json');
  const appMetadata = '{"description":"App settings"}';
  await mkdir(inputDir);
  await mkdir(outputDir);
  await writeFile(join(inputDir, 'check.svg'), svg);
  await writeFile(manifest, appMetadata);

  await generateIconFont(config);
  assert.equal(await readFile(manifest, 'utf8'), appMetadata);
  assert.deepEqual(await readCodepoints(join(outputDir, '.re-svg', 'app-icons', 'codepoints.json')), new Map([['check', 0xf101]]));
});

test('missing mapping warnings require evidence of prior generation', () => {
  const empty = { codepoints: {}, batches: {} };
  assert.equal(warningForMissingMapping(new Map()), undefined);
  assert.equal(warningForMissingMapping(new Map(), empty), undefined);
  const warning = /may reassign existing icons/;
  assert.match(warningForMissingMapping(new Map([['css', 'hash']])) ?? '', warning);
  assert.match(warningForMissingMapping(new Map(), { ...empty, codepoints: { check: 61700 } }) ?? '', warning);
  assert.match(warningForMissingMapping(new Map(), { ...empty, fontHashes: {} }) ?? '', warning);
});

test('a custom JSON mapping preserves existing and newly assigned codepoints across runs', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const codepointsFile = join(outputDir, 'demo.json');
  const config = { inputDir, outputDir, name: 'demo', codepointsFile };
  await mkdir(inputDir);
  await mkdir(outputDir);
  await writeFile(join(inputDir, 'check.svg'), svg);
  await writeFile(join(inputDir, 'plus.svg'), svg);
  await writeFile(codepointsFile, '{"check":61700}');
  await generateIconFont(config);
  const mapping = await readCodepoints(codepointsFile);
  assert.equal(mapping?.get('check'), 61700);
  assert.ok(mapping?.has('plus'));
  await generateIconFont(config);
  assert.deepEqual(await readCodepoints(codepointsFile), mapping);
  await assert.rejects(generateIconFont({ ...config, codepointsFile: join(outputDir, 'demo.css') }), /must be a \.json file/);
});

test('missing mapping warns before generation without importing public JSON', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const config = { inputDir, outputDir, name: 'app-icons', fontTypes: ['woff2'], assetTypes: ['css'] };
  const manifest = join(outputDir, 'app-icons.json');
  const mapping = join(outputDir, '.re-svg', 'app-icons', 'codepoints.json');
  await mkdir(inputDir);
  await mkdir(outputDir);
  await writeFile(join(inputDir, 'check.svg'), svg);
  const warn = t.mock.method(console, 'warn', () => {});
  await generateIconFont(config);
  assert.equal(warn.mock.callCount(), 0);
  assert.deepEqual(await readCodepoints(mapping), new Map([['check', 0xf101]]));

  await unlink(mapping);
  const replacement = '{"check":61700}';
  await writeFile(manifest, replacement);
  await generateIconFont({ ...config, assetTypes: ['css'] });
  assert.deepEqual(await readCodepoints(mapping), new Map([['check', 0xf101]]));
  assert.equal(await readFile(manifest, 'utf8'), replacement);
  assert.equal(warn.mock.callCount(), 1);
  assert.match(String(warn.mock.calls[0].arguments[0]), /may reassign existing icons/);
  await generateIconFont({ ...config, assetTypes: ['css'] });
  assert.equal(warn.mock.callCount(), 1);

  await unlink(mapping);
  await unlink(join(outputDir, '.re-svg', 'app-icons', 'gallery.json'));
  await unlink(manifest);
  await mkdir(manifest);
  await generateIconFont({ ...config, assetTypes: ['css'] });
  assert.equal(warn.mock.callCount(), 2);
  assert.deepEqual(await readdir(manifest), []);
});

test('replacing generated CSS preserves hard links to the original contents', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const config = { inputDir, outputDir, name: 'app-icons', fontTypes: ['woff2'], assetTypes: ['css'] };
  const css = join(outputDir, 'app-icons.css');
  const check = join(inputDir, 'check.svg');
  const plus = join(inputDir, 'plus.svg');
  const firstCopy = join(directory, 'original.css');
  const secondCopy = join(directory, 'expanded.css');
  await mkdir(inputDir);
  await writeFile(check, svg);
  await generateIconFont(config);
  const original = await readFile(css, 'utf8');
  await link(css, firstCopy);

  await writeFile(plus, svg);
  await generateIconFont(config);
  const expanded = await readFile(css, 'utf8');
  assert.notEqual(expanded, original);
  assert.equal(await readFile(firstCopy, 'utf8'), original);
  await link(css, secondCopy);

  await unlink(check);
  await unlink(plus);
  await generateIconFont(config);
  assert.equal(await readFile(css, 'utf8'), '');
  assert.equal(await readFile(secondCopy, 'utf8'), expanded);
});

test('symbolic links cannot overwrite unowned targets but matching recorded targets can regenerate', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const config = { inputDir, outputDir, name: 'app-icons', fontTypes: ['woff2'], assetTypes: ['css'] };
  const css = join(outputDir, 'app-icons.css');
  const target = join(directory, 'stylesheet.css');
  const original = '/* existing stylesheet */';
  await mkdir(inputDir);
  await mkdir(outputDir);
  await writeFile(join(inputDir, 'check.svg'), svg);
  await writeFile(target, original);
  try {
    await symlink(target, css, 'file');
  } catch (error) {
    if (process.platform !== 'win32' || (error as NodeJS.ErrnoException).code !== 'EPERM') { throw error; }

    t.skip('Creating symbolic links requires Developer Mode or additional privileges on this Windows host.');
    return;
  }

  await assert.rejects(generateIconFont(config), /Refusing to overwrite/);
  assert.equal(await readFile(target, 'utf8'), original);
  await unlink(css);
  await generateIconFont(config);
  await writeFile(target, await readFile(css));
  await unlink(css);
  await symlink(target, css, 'file');
  await writeFile(join(inputDir, 'plus.svg'), svg);
  await generateIconFont(config);
  assert.ok((await lstat(css)).isSymbolicLink());
  assert.match(await readFile(target, 'utf8'), /\.icon-plus::before/);

  await unlink(target);
  await assert.rejects(generateIconFont(config), /ENOENT/);
  await assert.rejects(readFile(target), { code: 'ENOENT' });
});

for (const suffix of ['assets', 'codepoints']) {
  const names = ['app-icons', `app-icons.${suffix}`];
  for (const generationOrder of [names, [...names].reverse()]) {
    test(`isolates shared-output fonts generated in order ${generationOrder.join(' then ')}`, async t => {
      const directory = await temporaryDirectory(t);
      const outputDir = join(directory, 'output');
      const stateRoot = join(outputDir, '.re-svg');

      const output = (name: string, extension: string) => { return join(outputDir, `${name}.${extension}`); };

      const state = (name: string, filename: string) => { return join(stateRoot, name, filename); };

      for (const name of generationOrder) {
        const inputDir = join(directory, name);
        await mkdir(inputDir);
        await writeFile(join(inputDir, `${name === names[0] ? 'check' : 'star'}.svg`), svg);
        await generateIconFont({ inputDir, outputDir, name, fontTypes: ['woff2'], assetTypes: ['css'] });
      }
      assert.deepEqual((await readdir(stateRoot)).sort(), names);
      assert.deepEqual(await readCodepoints(state(names[0], 'codepoints.json')), new Map([['check', 0xf101]]));
      assert.deepEqual(await readCodepoints(state(names[1], 'codepoints.json')), new Map([['star', 0xf101]]));

      const [emptied, untouched] = generationOrder;
      const untouchedFiles = [
        output(untouched, 'woff2'), output(untouched, 'css'), state(untouched, 'gallery.json'),
        state(untouched, 'assets.json'), state(untouched, 'codepoints.json')
      ];
      const untouchedBefore = await Promise.all(untouchedFiles.map(path => { return readFile(path); }));
      const history = await readFile(state(emptied, 'codepoints.json'));
      const inputDir = join(directory, emptied);
      await unlink(join(inputDir, `${emptied === names[0] ? 'check' : 'star'}.svg`));
      await generateIconFont({ inputDir, outputDir, name: emptied, fontTypes: ['woff2'] });

      assert.deepEqual(JSON.parse(await readFile(state(emptied, 'gallery.json'), 'utf8')).codepoints, {});
      await assert.rejects(readFile(output(emptied, 'woff2')), { code: 'ENOENT' });
      assert.deepEqual(await readFile(state(emptied, 'codepoints.json')), history);
      assert.deepEqual(await Promise.all(untouchedFiles.map(path => { return readFile(path); })), untouchedBefore);
    });
  }
}

test('keeps custom codepoint files outside reserved font state', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const config = { inputDir, outputDir, name: 'app-icons', fontTypes: ['woff2'] };
  await mkdir(inputDir);
  await writeFile(join(inputDir, 'check.svg'), svg);
  await assert.rejects(generateIconFont({ ...config, name: '../other' }), /without path separators/);
  await assert.rejects(generateIconFont({
    ...config, codepointsFile: join(outputDir, '.re-svg', 'different-font', 'assets.json')
  }), /reserved \.re-svg directory/);
  await assert.rejects(readFile(join(outputDir, '.re-svg', 'different-font', 'assets.json')), { code: 'ENOENT' });
});

test('gives font names with trailing dots distinct portable state directories', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const stateRoot = join(outputDir, '.re-svg');
  await mkdir(inputDir);
  await writeFile(join(inputDir, 'check.svg'), svg);
  for (const name of ['app-icons', 'app-icons.']) {
    await generateIconFont({ inputDir, outputDir, name, fontTypes: ['woff2'], assetTypes: [] });
  }
  const folders = await readdir(stateRoot);
  assert.equal(folders.length, 2);
  assert.ok(folders.includes('app-icons'));
  const alternate = folders.find(folder => { return folder !== 'app-icons'; })!;
  assert.match(alternate, /^~[a-f0-9]{64}$/);
  assert.deepEqual(await readCodepoints(join(stateRoot, alternate, 'codepoints.json')), new Map([['check', 0xf101]]));
});

test('generates and clears a font whose filename is close to the filesystem limit', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'output');
  const name = 'x'.repeat(220);
  const config = { inputDir, outputDir, name, fontTypes: ['woff2'], assetTypes: [] };
  const source = join(inputDir, 'check.svg');
  const font = join(outputDir, `${name}.woff2`);
  const metadata = join(outputDir, '.re-svg', name, 'gallery.json');
  await mkdir(inputDir);
  await writeFile(source, svg);

  await generateIconFont(config);
  assert.equal((await readFile(font)).toString('ascii', 0, 4), 'wOF2');
  assert.deepEqual(JSON.parse(await readFile(metadata, 'utf8')).codepoints, { check: 0xf101 });
  await unlink(source);
  await generateIconFont(config);
  await assert.rejects(readFile(font), { code: 'ENOENT' });
  assert.deepEqual(JSON.parse(await readFile(metadata, 'utf8')).codepoints, {});
});

test('switching React languages keeps both modules current and protects edited siblings', async t => {
  const directory = await temporaryDirectory(t);
  const inputDir = join(directory, 'icons');
  const outputDir = join(directory, 'assets');
  const run = (language: string) => {
    return generateIconFont({ inputDir, outputDir, name: 'icons', reactComponent: join(directory, 'Icon.' + language) });
  };
  await mkdir(inputDir);
  await writeFile(join(inputDir, 'first.svg'), svg);
  await run('jsx');
  await writeFile(join(inputDir, 'next.svg'), svg);
  await run('tsx');
  const js = join(outputDir, 'icons.icon-data.js');
  const ts = join(outputDir, 'icons.icon-data.ts');
  assert.match(await readFile(js, 'utf8'), /Next/);
  await unlink(join(inputDir, 'first.svg'));
  await run('jsx');
  assert.doesNotMatch(await readFile(ts, 'utf8'), /First/);
  await writeFile(js, 'custom');
  await unlink(join(inputDir, 'next.svg'));
  await assert.rejects(run('tsx'), /untracked or modified/);
  assert.equal(await readFile(js, 'utf8'), 'custom');
  assert.match(await readFile(ts, 'utf8'), /Next/);
});
