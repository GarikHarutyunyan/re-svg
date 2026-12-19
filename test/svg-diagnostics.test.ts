import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { svgProblem } from '../src/generator/svg-diagnostics.js';
import { generateIconFont } from '../src/index.js';

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';
const legacy = '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">' + svg;

test('inspects SVG structure and keeps legacy doctypes local', () => {
  for (const context of ['upload', 'generation'] as const) {
    for (const source of [svg, '<svg/>', '<?xml version="1.0"?><s:svg xmlns:s="http://www.w3.org/2000/svg"/>']) {
      assert.equal(svgProblem(source, context), undefined);
    }

    for (const source of ['<svg>', '<svg><g></svg>', '<svg>&unknown;</svg>']) {
      assert.match(svgProblem(source, context) ?? '', /Malformed XML/);
    }

    assert.match(svgProblem('<svg><path id="a" id="b"/></svg>', context) ?? '', /Duplicate XML attribute/);
    assert.equal(svgProblem('<svg id="a"><g id="b"/><g id="c"/></svg>', context), undefined);
    assert.match(svgProblem('', context) ?? '', /root/);
    assert.match(svgProblem('<html><svg/></html>', context) ?? '', /root/);
    assert.match(svgProblem('<svg/><svg/>', context) ?? '', /Multiple root/);
    assert.match(svgProblem('<svg xmlns="urn:wrong"/>', context) ?? '', /namespace.*xmlns/);
  }

  assert.match(svgProblem(legacy, 'upload') ?? '', /Remove the DOCTYPE/);
  assert.equal(svgProblem(legacy, 'generation'), undefined);
});

function snapshot(folder: string) {
  const files = readdirSync(folder, { recursive: true, withFileTypes: true });

  return Object.fromEntries(files.filter(file => { return file.isFile(); }).map(file => {
    const path = join(file.parentPath, file.name);

    return [path, readFileSync(path)];
  }));
}

test('Node and CLI report all invalid files in order and preserve assets and mappings', async t => {
  const cwd = mkdtempSync(join(tmpdir(), 're-svg-batch-'));
  t.after(() => { rmSync(cwd, { recursive: true, force: true }); });
  const inputDir = join(cwd, 'icons');
  const outputDir = join(cwd, 'out');
  const config = { inputDir, outputDir, name: 'app', fontTypes: ['woff2'] };
  mkdirSync(join(inputDir, 'nested'), { recursive: true });
  writeFileSync(join(inputDir, 'original.svg'), legacy);
  await generateIconFont(config);
  writeFileSync(join(outputDir, 'keep.txt'), 'user file');
  const before = snapshot(outputDir);
  writeFileSync(join(inputDir, 'z.svg'), '<svg xmlns="urn:wrong"/>');
  writeFileSync(join(inputDir, 'nested/b.svg'), '<html/>');
  writeFileSync(join(inputDir, 'a.svg'), '<svg><g></svg>');
  writeFileSync(join(inputDir, 'valid.svg'), svg);
  const problems = /SVG validation failed:\r?\na\.svg: Malformed XML[^\n]*\nnested\/b\.svg: Expected an <svg> root[^\n]*\nz\.svg: Unexpected SVG namespace/;
  await assert.rejects(generateIconFont(config), problems);
  assert.deepEqual(snapshot(outputDir), before);

  const read = fs.readFile;
  const mock = t.mock.method(fs, 'readFile', async (path: string, encoding?: BufferEncoding) => {
    if (path.endsWith('original.svg')) {
      throw new Error('Access denied');
    }

    return read(path, encoding);
  });
  await assert.rejects(generateIconFont(config), /original\.svg: Cannot read file/);
  mock.mock.restore();
  assert.deepEqual(snapshot(outputDir), before);

  const cli = join(__dirname, '../../../lib/cli.js');
  const result = spawnSync(process.execPath, [cli, '-i', 'icons', '-o', 'out', '-n', 'app'], { cwd, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.match(result.stderr, problems);
  assert.deepEqual(snapshot(outputDir), before);

  for (const file of ['a.svg', 'nested/b.svg', 'z.svg']) {
    writeFileSync(join(inputDir, file), svg);
  }

  await generateIconFont(config);
  const mapping = JSON.parse(readFileSync(join(outputDir, '.re-svg/app/codepoints.json'), 'utf8'));
  assert.equal(Object.keys(mapping).length, 5);
});
