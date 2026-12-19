import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

const script = join(__dirname, '../.github/scripts/release-notes.js');

function extractNotes(t: TestContext, notes: string, tag = 'v0.4.0', version = '0.4.0') {
  const directory = mkdtempSync(join(tmpdir(), 're-svg-release-notes-'));
  t.after(() => { return rmSync(directory, { recursive: true, force: true }); });
  writeFileSync(join(directory, 'package.json'), JSON.stringify({ name: 're-svg-pack', version }));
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

test('selects the publication channel and isolates adjacent candidate and stable notes', t => {
  const history = '# v1.0.0\nStable\n# v1.0.0-rc.12\nSecond\n# v1.0.0-rc.1\nFirst\n# v0.8.0\nOlder';

  for (const [version, body, channel] of [
    ['1.0.0', 'Stable', 'latest'],
    ['1.0.0-rc.12', 'Second', 'next'],
    ['1.0.0-rc.1', 'First', 'next']
  ]) {
    const { result, notes } = extractNotes(t, history, `v${version}`, version);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, `npm_tag=${channel}\nprerelease=${channel === 'next'}\n`);
    assert.equal(notes, `${body}\n\n[npm package](https://www.npmjs.com/package/re-svg-pack/v/${version})\n`);
  }
});

test('rejects malformed candidate tags before selecting a channel', t => {
  for (const suffix of ['rc.0', 'rc.01', 'rc', 'rc.1.2', 'beta.1', 'rc.1+build']) {
    const version = `1.0.0-${suffix}`;
    const { result, notes } = extractNotes(t, `# v${version}\nNotes`, `v${version}`, version);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Usage:/);
    assert.equal(result.stdout, '');
    assert.equal(notes, undefined);
  }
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
