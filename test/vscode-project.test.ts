import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { createProjectController, preferredProject } from '../extensions/vscode/src/project-controller';
import { inspectProject } from '../extensions/vscode/src/project-state';

const gallery = {
    font: 'test', state: { codepoints: { check: 0xf100 }, batches: {} },
    copyMode: 'name' as const, iconNamesById: { check: 'Check' }
};

const fixture = () => {
    const written: string[] = [];
    const controller = createProjectController({ writeText: async text => { written.push(text); } });
    const project = { readGallery: async () => { return gallery; }, isAvailable: async () => { return true; } };
    controller.select(project);
    const load = async () => {
        const result = await controller.request(project, { type: 'load' });
        assert.ok(typeof result === 'object' && 'revision' in result);
        return result.revision;
    };
    const copy = (revision: number) => { return controller.request(project, { type: 'copy', revision, iconId: 'check' }); };
    return { controller, project, written, load, copy };
};

test('only auto-select a sole project when no remembered selection is missing', () => {
    const a = { key: 'file:///a' };
    const b = { key: 'file:///b' };
    assert.equal(preferredProject([a]), a);
    assert.equal(preferredProject([a, b]), undefined);
    assert.equal(preferredProject([a, b], b.key), b);
    assert.equal(preferredProject([a], b.key), undefined);
});

test('late refresh cannot replace the newest shared snapshot', async () => {
    const { project, written, load, copy } = fixture();
    const first = await load();
    let finish!: () => void;
    const wait = new Promise<void>(resolve => { finish = resolve; });
    project.readGallery = async () => { await wait; return gallery; };
    const late = load();
    project.readGallery = async () => { return gallery; };
    const newest = await load();
    finish();
    await assert.rejects(late, /superseded/);
    assert.deepEqual(await copy(first), { code: 'stale-copy' });
    assert.equal(await copy(newest), 'check');
    assert.deepEqual(written, ['check']);
});

test('removed projects and failed refreshes invalidate clipboard access', async () => {
    const { project, written, load, copy } = fixture();
    const revision = await load();
    project.isAvailable = async () => { return false; };
    assert.deepEqual(await copy(revision), { code: 'stale-copy' });
    await assert.rejects(load(), /removed/);
    project.isAvailable = async () => { return true; };
    project.readGallery = async () => { throw new Error('missing assets'); };
    await assert.rejects(load(), /missing assets/);
    assert.deepEqual(await copy(revision), { code: 'stale-copy' });
    assert.deepEqual(written, []);
});

test('closing or switching projects rejects pending and subsequent old requests', async () => {
    for (const isClosing of [true, false]) {
        const { controller, project, written, load, copy } = fixture();
        const revision = await load();
        const pending = copy(revision);
        const refreshing = load();
        controller.select(isClosing ? undefined : { ...project });
        assert.deepEqual(await pending, { code: 'stale-copy' });
        await assert.rejects(refreshing, /superseded/);
        await assert.rejects(copy(revision), /closed or changed/);
        assert.deepEqual(written, []);
    }
});

test('setup inspects config, nearest package and SVG sources before generation', async t => {
    const root = await mkdtemp(join(tmpdir(), 're-svg-project-'));
    t.after(() => { return rm(root, { recursive: true, force: true }); });
    const app = join(root, 'app');
    const path = join(app, 're-svg.config.json');
    const inspect = () => { return inspectProject(root, path); };
    assert.deepEqual(await inspect(), { hasConfig: false, dependency: 'missing' });
    await mkdir(app);
    await writeFile(path, '{"inputDir":"./icons"}');
    assert.deepEqual(await inspect(), { hasConfig: true, dependency: 'missing', source: 'missing', hasMetadata: false });
    const install = async (folder: string, version: string) => {
        const dir = join(folder, 'node_modules', 're-svg-pack');
        await mkdir(dir, { recursive: true });
        await writeFile(join(dir, 'package.json'), JSON.stringify({ name: 're-svg-pack', version }));
    };
    await install(root, '1.0.0');
    await mkdir(join(app, 'icons', 'nested'), { recursive: true });
    assert.deepEqual(await inspect(), { hasConfig: true, dependency: 'compatible', source: 'empty', hasMetadata: false });
    await install(app, '0.9.0');
    await writeFile(join(app, 'icons', 'nested', 'arrow.svg'), '<svg/>');
    assert.deepEqual(await inspect(), { hasConfig: true, dependency: 'incompatible', source: 'populated', hasMetadata: false });
});
