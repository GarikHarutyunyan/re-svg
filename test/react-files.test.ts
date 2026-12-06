import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createReactFiles, writeReactFiles } from '../src/react-files.js';

test('uses relative imports and typed names for a TypeScript component', () => {
  const result = createReactFiles('src/components/AppIcon/index.tsx', 'src/generated', 'app-icons', {
    'arrow-left': 61697
  }, 'Icon');
  assert.equal(result.dataPath, join('src/generated', 'app-icons.icon-data.ts'));
  assert.match(result.data, /"ArrowLeft": "arrow-left"/);
  assert.match(result.data, /as const/);
  assert.ok(result.component.includes('../../generated/app-icons.css'));
  assert.ok(result.component.includes('../../generated/app-icons.icon-data.js'));
});

test('uses JavaScript data for JSX components', () => {
  const result = createReactFiles('src/Icon.jsx', 'src/generated', 'app-icons', { check: 61697 }, 'Icon');
  assert.equal(result.dataPath, join('src/generated', 'app-icons.icon-data.js'));
  assert.doesNotMatch(result.data, /as const/);
  assert.doesNotMatch(result.component, /interface IconProps/);
});

test('rejects paths without a supported React extension', () => {
  assert.throws(() => createReactFiles('src/Icon.js', 'src/generated', 'app-icons', {}, 'Icon'), /\.tsx or \.jsx/);
});

test('rejects ambiguous icon names', () => {
  assert.throws(() => createReactFiles('src/Icon.tsx', 'src/generated', 'app-icons', {
    'arrow-left': 61697,
    arrow_left: 61698
  }, 'Icon'), /both produce the generated name "ArrowLeft"/);
});

test('refreshes font data while preserving an edited component', async t => {
  const directory = await mkdtemp(join(tmpdir(), 're-svg-react-files-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const componentPath = join(directory, 'components', 'Icon.tsx');
  const outputDir = join(directory, 'generated');
  await mkdir(outputDir);

  const first = createReactFiles(componentPath, outputDir, 'app-icons', { check: 61697 }, 'Icon');
  await writeReactFiles(componentPath, first);
  assert.equal(await readFile(componentPath, 'utf8'), first.component);

  const edited = first.component + '// Local customization\n';
  await writeFile(componentPath, edited);
  const second = createReactFiles(componentPath, outputDir, 'app-icons', { check: 61697, plus: 61698 }, 'Icon');
  await writeReactFiles(componentPath, second);
  assert.equal(await readFile(componentPath, 'utf8'), edited);
  assert.equal(await readFile(second.dataPath, 'utf8'), second.data);
});
