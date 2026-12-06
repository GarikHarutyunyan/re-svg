import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../.github/scripts/release-notes.mjs', import.meta.url));

function extractNotes(t, notes, tag = 'v0.4.0') {
  const directory = mkdtempSync(join(tmpdir(), 're-svg-release-notes-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  writeFileSync(join(directory, 'package.json'), '{"name":"re-svg-pack","version":"0.4.0"}');
  writeFileSync(join(directory, 'RELEASE_NOTES.md'), notes);
  const output = join(directory, 'notes.md');
  const result = spawnSync(process.execPath, [script, tag, output], { cwd: directory, encoding: 'utf8' });
  assert.ifError(result.error);
  return { result, notes: existsSync(output) ? readFileSync(output, 'utf8') : undefined };
}

test('extracts only the tagged release notes and appends its npm URL', t => {
  const { result, notes } = extractNotes(t, '# v0.4.0\r\n\r\n## Changes\r\n\r\nNew config\r\n\r\n# v0.3.0\r\n\r\nOld notes');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(notes, '## Changes\n\nNew config\n\n[npm package](https://www.npmjs.com/package/re-svg-pack/v/0.4.0)\n');
});

test('rejects a tag that differs from the manifest version', t => {
  const { result, notes } = extractNotes(t, '# v0.3.0\nPrevious release', 'v0.3.0');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /does not match re-svg-pack@0\.4\.0/);
  assert.equal(notes, undefined);
});

test('rejects an invalid release tag', t => {
  const { result, notes } = extractNotes(t, '# v0.4.0\nNew config', 'v00.4.0');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Usage:/);
  assert.equal(notes, undefined);
});

test('rejects a missing release heading', t => {
  const { result, notes } = extractNotes(t, '# v0.3.0\nPrevious release');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Missing # v0\.4\.0 section/);
  assert.equal(notes, undefined);
});

test('rejects an empty release heading', t => {
  const { result, notes } = extractNotes(t, '# v0.4.0\n\n# v0.3.0\nPrevious release');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Release notes for v0\.4\.0 are empty/);
  assert.equal(notes, undefined);
});