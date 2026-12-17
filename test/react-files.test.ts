import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { generateIconFont } from '../src/index.js';
import { createReactFiles, resolveReactPaths } from '../src/react/react-files.js';

test('uses relative imports and typed names for a TypeScript component', () => {
  const result = createReactFiles('src/components/AppIcon/index.tsx', 'src/generated', 'app-icons', {
    'arrow-left': 61697
  }, 'Icon');
  assert.equal(result.dataPath, join('src/generated', 'app-icons.icon-data.ts'));
  assert.match(result.data, /"ArrowLeft": "arrow-left"/);
  assert.match(result.data, /as const/);
  assert.match(result.component, /export const Icon = \(props: IIconProps\): React\.ReactElement => \{/);
  assert.ok(result.component.includes('../../generated/app-icons.css'));
  assert.ok(result.component.includes('../../generated/app-icons.icon-data.js'));
});

test('uses JavaScript data for JSX components', () => {
  const result = createReactFiles('src/Icon.jsx', 'src/generated', 'app-icons', { check: 61697 }, 'Icon');
  assert.equal(result.dataPath, join('src/generated', 'app-icons.icon-data.js'));
  assert.doesNotMatch(result.data, /as const/);
  assert.doesNotMatch(result.component, /interface IIconProps/);
  assert.match(result.component, /export const Icon = \(props\) => \{/);
});

test('gallery validation can check wrapper paths and names without rendering a component', () => {
  const paths = resolveReactPaths('src/Icon.tsx', 'assets', 'icons', 'AppIcon');
  assert.equal(paths.dataPath, join('assets', 'icons.icon-data.ts'));
  assert.equal(paths.cssImport, '"../assets/icons.css"');
  assert.equal(paths.dataImport, '"../assets/icons.icon-data.js"');

  for (const name of ['IconName', 'bad-name']) {
    assert.throws(() => { resolveReactPaths('src/Icon.jsx', 'assets', 'icons', name); }, /PascalCase/);
  }
});

test('rejects paths without a supported React extension', () => {
  assert.throws(() => { return createReactFiles('src/Icon.js', 'src/generated', 'app-icons', {}, 'Icon'); }, /\.tsx or \.jsx/);
});

test('rejects ambiguous icon names', () => {
  assert.throws(() => { return createReactFiles('src/Icon.tsx', 'src/generated', 'app-icons', {
    'arrow-left': 61697,
    arrow_left: 61698
  }, 'Icon'); }, /both produce the generated name "ArrowLeft"/);
});

test('refreshes font data while preserving an edited component', async t => {
  const directory = await mkdtemp(join(tmpdir(), 're-svg-react-files-'));
  t.after(() => { return rm(directory, { recursive: true, force: true }); });
  const componentPath = join(directory, 'components', 'Icon.tsx');
  const outputDir = join(directory, 'generated');
  const inputDir = join(directory, 'icons');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';
  const config = { inputDir, outputDir, name: 'app-icons', fontTypes: ['woff2'], reactComponent: componentPath };
  await mkdir(inputDir);
  await writeFile(join(inputDir, 'check.svg'), svg);

  const first = createReactFiles(componentPath, outputDir, 'app-icons', { check: 61697 }, 'Icon');
  await generateIconFont(config);
  assert.equal(await readFile(componentPath, 'utf8'), first.component);

  const edited = first.component + '// Local customization\n';
  await writeFile(componentPath, edited);
  const second = createReactFiles(componentPath, outputDir, 'app-icons', { check: 61697, plus: 61698 }, 'Icon');
  await writeFile(join(inputDir, 'plus.svg'), svg);
  await generateIconFont(config);
  assert.equal(await readFile(componentPath, 'utf8'), edited);
  assert.equal(await readFile(second.dataPath, 'utf8'), second.data);
});
