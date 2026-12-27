import assert from 'node:assert/strict';
import { existsSync, promises as fs, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { test, type TestContext } from 'node:test';

import { generate, installArgs, run } from '../extensions/vscode/src/commands';
import { checkPath, importBatch, loadSettings, prepareManifest, reviewBatch, saveSettings, validateSettings } from '../extensions/vscode/src/project-tools';

const fixture = async (t: TestContext) => {
    const root = await mkdtemp(join(tmpdir(), 're svg tools '));
    t.after(() => { return rm(root, { recursive: true, force: true }); });
    const path = join(root, 're-svg.config.json');
    const input = join(root, 'icons');
    await mkdir(input);
    await writeFile(path, '{"inputDir":"icons","outputDir":"out"}');
    return { root, path, input, check: () => {} };
};
const uploads = ['back', 'forward'].map(name => {
    return { name, original: name + '.svg', svg: '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h5v5z"/></svg>' };
});

test('offer regeneration only for effective generation changes after saving settings', async t => {
    const target = await fixture(t);
    const original = await loadSettings(target);
    const copy = await saveSettings(target, '{"inputDir":"./icons","outputDir":"out","gallery":{"copyOnClick":"component"}}', original.version);
    assert.equal(copy.generationChanged, false);
    const defaults = await saveSettings(target, '{"inputDir":"icons","outputDir":"./out","fontTypes":["woff2"]}', copy.version);
    assert.equal(defaults.generationChanged, false);
    const fonts = await saveSettings(target, '{"inputDir":"icons","outputDir":"out","fontTypes":["ttf"]}', defaults.version);
    assert.equal(fonts.generationChanged, true);
    const output = await saveSettings(target, '{"inputDir":"icons","outputDir":"other","fontTypes":["ttf"]}', fonts.version);
    assert.equal(output.generationChanged, true);
});

test('settings reject stale versions, invalid paths, dirty targets and invalid fields', async t => {
    const target = await fixture(t);
    const file = await loadSettings(target);
    const contents = '{"inputDir":"icons","gallery":{"copyOnClick":"component"}}';
    const next = await saveSettings(target, contents, file.version);
    assert.equal((await loadSettings(target)).version, next.version);
    await assert.rejects(saveSettings(target, file.contents, file.version), /changed on disk/);
    await assert.rejects(validateSettings(target, '{"inputDir":"../outside"}'), /workspace/);
    await assert.rejects(validateSettings(target, '{"inputDir":"icons","react":{"componentPath":"bad.ts"}}'), /tsx/);
    await assert.rejects(validateSettings(target, '{"inputDir":"icons","unknown":true}'), /Unknown/);
    await assert.rejects(validateSettings(target, '{}'), /input folder/);
    await assert.rejects(saveSettings({ ...target, check: () => { throw new Error('dirty'); } }, contents, next.version), /dirty/);
    assert.equal(await readFile(target.path, 'utf8'), contents);
});

test('linked parents are rejected even for new destinations', async t => {
    const target = await fixture(t);
    const alias = join(target.root, 'alias');
    await symlink(target.input, alias, 'junction');
    await assert.rejects(checkPath(target.root, join(alias, 'future', 'icon.svg')), /links/);
});

test('review rejects invalid batches, repeats collision checks and binds approval to settings', async t => {
    const target = await fixture(t);
    await assert.rejects(reviewBatch(target, []), /100/);
    const review = await reviewBatch(target, uploads);
    assert.equal(review.destination, target.input);
    assert.deepEqual(review.rows.map(row => { return row.id; }), ['back', 'forward']);
    const fail = async () => { assert.fail('should not generate'); };
    await assert.rejects(importBatch(target, uploads.slice(1), review.version, fail), /changed/);
    await writeFile(join(target.input, 'forward.svg'), 'mine');
    await assert.rejects(importBatch(target, uploads, review.version, fail), /changed/);
    await assert.rejects(readFile(join(target.input, 'back.svg')), { code: 'ENOENT' });
    await writeFile(target.path, '{"inputDir":"icons","name":"changed"}');
    await assert.rejects(importBatch(target, uploads, review.version, fail), /changed/);
});

test('failed generation removes only unchanged additions and keeps edits', async t => {
    const target = await fixture(t);
    const review = await reviewBatch(target, uploads);
    const edited = join(target.input, 'back.svg');
    await assert.rejects(importBatch(target, uploads, review.version, async () => {
        await writeFile(edited, 'user change');
        throw new Error('generation failed');
    }), /Preserved.*back.svg/);
    assert.equal(await readFile(edited, 'utf8'), 'user change');
    await assert.rejects(readFile(join(target.input, 'forward.svg')), { code: 'ENOENT' });
});

test('approved import runs exactly one local command with the selected config', async t => {
    const target = await fixture(t);
    const signal = new AbortController().signal;
    await assert.rejects(generate(target, signal), /re-svg-pack is missing\. Install re-svg-pack@1\.0\.0/);
    const dir = join(target.root, 'node_modules', 're-svg-pack');
    await mkdir(join(dir, 'lib'), { recursive: true });
    await writeFile(join(dir, 'package.json'), '{"name":"re-svg-pack","version":"1.0.0"}');
    await writeFile(join(dir, 'lib', 'cli.js'), 'require("node:fs").appendFileSync("runs", JSON.stringify(process.argv.slice(2)))');
    const { version } = await reviewBatch(target, uploads);
    await importBatch(target, uploads, version, async current => { await generate(target, signal, current); });
    assert.deepEqual(JSON.parse(await readFile(join(target.root, 'runs'), 'utf8')), ['--config', target.path]);
    assert.equal(await readFile(join(target.input, 'back.svg'), 'utf8'), uploads[0].svg);
});

test('install commands pin the version and local commands report failures and cancellation', async t => {
    const { root } = await fixture(t);
    assert.deepEqual(installArgs('npm'), ['install', 're-svg-pack@1.0.0', '--save-exact']);
    assert.deepEqual(installArgs('pnpm'), ['add', 're-svg-pack@1.0.0', '--exact']);
    const abort = new AbortController();
    await assert.rejects(run(root, process.execPath, ['-e', 'process.exit(2)'], abort.signal), /exit code 2/);
    const pending = run(root, process.execPath, ['-e', 'setInterval(() => {}, 1000)'], abort.signal);
    abort.abort();
    await assert.rejects(pending, /interrupted/);
});

test('installation creates a private local manifest only after approval and keeps the parent intact', async t => {
    const parent = await fixture(t);
    const app = join(parent.root, 'child');
    await mkdir(app);
    const target = { ...parent, path: join(app, 're-svg.config.json') };
    const manifest = join(app, 'package.json');
    const parentManifest = join(parent.root, 'package.json');
    await writeFile(parentManifest, '{"name":"parent"}');
    await assert.rejects(prepareManifest({ ...target, check: () => { throw new Error('cancelled'); } }, undefined), /cancelled/);
    await assert.rejects(readFile(manifest), { code: 'ENOENT' });
    await prepareManifest(target, undefined);
    const original = await readFile(manifest);
    assert.deepEqual(JSON.parse(original.toString()), { private: true });
    await prepareManifest(target, original);
    await writeFile(manifest, '{"name":"edited"}');
    await assert.rejects(prepareManifest(target, original), /manifest changed/);
    await assert.rejects(prepareManifest(target, undefined), /manifest changed/);
    assert.equal(await readFile(manifest, 'utf8'), '{"name":"edited"}');
    assert.equal(await readFile(parentManifest, 'utf8'), '{"name":"parent"}');
});

test('settings and setup reject regular files as folders but setup can create missing source folders', async t => {
    const target = await fixture(t);
    const original = await loadSettings(target);
    await writeFile(join(target.root, 'file'), 'keep');
    for (const contents of ['{"inputDir":"file"}', '{"inputDir":"icons","outputDir":"file"}']) {
        await assert.rejects(saveSettings(target, contents, original.version), /occupies the folder/);
        await assert.rejects(validateSettings(target, contents, true), /occupies the folder/);
    }
    const missing = '{"inputDir":"new","outputDir":"generated"}';
    await assert.rejects(saveSettings(target, missing, original.version), /does not exist/);
    assert.equal((await validateSettings(target, missing, true)).inputDir, join(target.root, 'new'));
    assert.equal((await loadSettings(target)).version, original.version);
});

test('an external edit just before publication is preserved', async t => {
    const target = await fixture(t);
    const original = await loadSettings(target);
    const external = '{"inputDir":"icons","name":"external"}';
    // Race the final version check after the replacement has been staged.
    target.check = () => {
        if (readdirSync(target.root).some(name => { return name.endsWith('.tmp'); })) {
            writeFileSync(target.path, external);
        }
    };
    await assert.rejects(saveSettings(target, original.contents, original.version), /changed on disk/);
    assert.equal(await readFile(target.path, 'utf8'), external);
    assert.deepEqual(readdirSync(target.root).sort(), ['icons', 're-svg.config.json']);
});

test('an interrupted save leaves the original configuration in place at every check', async t => {
    const target = await fixture(t);
    const original = await loadSettings(target);
    target.check = () => {
        assert.equal(readFileSync(target.path, 'utf8'), original.contents);
        if (readdirSync(target.root).some(name => { return name.endsWith('.tmp'); })) {
            throw new Error('interrupted');
        }
    };
    await assert.rejects(saveSettings(target, original.contents + ' ', original.version), /interrupted/);
    assert.equal(await readFile(target.path, 'utf8'), original.contents);
    assert.deepEqual(readdirSync(target.root).sort(), ['icons', 're-svg.config.json']);
});

test('rollback keeps a new save at the same path and reports the displaced edit', async t => {
    const target = await fixture(t);
    const { version } = await reviewBatch(target, uploads);
    const edited = join(target.input, 'back.svg');
    const rename = fs.rename;
    // Reproduce the editor saving a new version while the old file is being inspected.
    t.mock.method(fs, 'rename', async (from: string, to: string) => {
        await rename(from, to);
        if (from === edited) {
            await writeFile(edited, 'newer edit', { flag: 'wx' });
        }
    });
    await assert.rejects(importBatch(target, uploads, version, async () => {
        await writeFile(edited, 'first edit');
        throw new Error('generation failed');
    }), /Preserved: .*\.recovery/);
    assert.equal(await readFile(edited, 'utf8'), 'newer edit');
    const recovery = readdirSync(target.input).find(name => { return name.endsWith('.recovery'); });
    assert.ok(recovery);
    assert.equal(await readFile(join(target.input, recovery), 'utf8'), 'first edit');
    assert.equal(existsSync(join(target.input, 'forward.svg')), false);
});

test('a generator already holding a lock gets to release it before a retry', async t => {
    const target = await fixture(t);
    const dir = join(target.root, 'node_modules', 're-svg-pack');
    const lock = join(target.root, 'generation.lock');
    const abort = new AbortController();
    await mkdir(join(dir, 'lib'), { recursive: true });
    await writeFile(join(dir, 'package.json'), '{"name":"re-svg-pack","version":"1.0.0"}');
    await writeFile(join(dir, 'lib', 'cli.js'), [
        'const fs = require("node:fs");',
        'fs.writeFileSync("generation.lock", "", { flag: "wx" });',
        'setTimeout(() => fs.unlinkSync("generation.lock"), 500);'
    ].join('\n'));
    const started = generate(target, abort.signal);
    for (let i = 0; i < 500 && !existsSync(lock); i++) {
        await wait(10);
    }
    assert.ok(existsSync(lock));
    abort.abort();
    await started;
    assert.equal(existsSync(lock), false);
    await assert.rejects(generate(target, abort.signal), { name: 'AbortError' });
    await generate(target, new AbortController().signal);
    assert.equal(existsSync(lock), false);
});
