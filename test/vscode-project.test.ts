import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

import { createProjectController, preferredProject } from '../extensions/vscode/src/project-controller';
import { galleryVisibility } from '../extensions/vscode/view-state';
import { inspectProject, requireGenerator } from '../extensions/vscode/src/project-state';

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
    project.isAvailable = async () => { return true; };
    assert.deepEqual(await copy(revision), { code: 'stale-copy' });
    project.isAvailable = async () => { return false; };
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
    await assert.rejects(requireGenerator(root, app), /is missing/);
    await install(root, '1.0.0');
    assert.equal((await inspect()).dependency, 'incomplete');
    await assert.rejects(requireGenerator(root, app), /generator is missing/);
    const lib = join(root, 'node_modules', 're-svg-pack', 'lib');
    await mkdir(lib);
    await writeFile(join(lib, 'cli.js'), '');
    assert.equal(await requireGenerator(root, app), await realpath(join(lib, 'cli.js')));
    await mkdir(join(app, 'icons', 'nested'), { recursive: true });
    assert.deepEqual(await inspect(), { hasConfig: true, dependency: 'compatible', source: 'empty', hasMetadata: false });
    await install(app, '0.9.0');
    await assert.rejects(requireGenerator(root, app), /incompatible/);
    await writeFile(join(app, 'icons', 'nested', 'arrow.svg'), '<svg/>');
    assert.deepEqual(await inspect(), { hasConfig: true, dependency: 'incompatible', source: 'populated', hasMetadata: false });
});

test('switching views reuses the snapshot until manual refresh', async () => {
    const { controller, project, load } = fixture();
    const revision = await load();
    const cached = await controller.request(project, { type: 'snapshot' });
    assert.ok(typeof cached === 'object' && 'revision' in cached);
    assert.equal(cached.revision, revision);
    assert.notEqual(await load(), revision);
});

test('a slower first availability check cannot overwrite the latest copy', async () => {
    const { project, load, copy, written } = fixture();
    const revision = await load();
    let finish!: (value: boolean) => void;
    project.isAvailable = () => { return new Promise(resolve => { finish = resolve; }); };
    const earlier = copy(revision);
    project.isAvailable = async () => { return true; };
    assert.equal(await copy(revision), 'check');
    finish(true);
    assert.deepEqual(await earlier, { code: 'stale-copy' });
    assert.deepEqual(written, ['check']);
});

test('clipboard writes finish in order even when the first write is already in progress', async () => {
    let release!: () => void;
    let started!: () => void;
    const waiting = new Promise<void>(resolve => { release = resolve; });
    const ready = new Promise<void>(resolve => { started = resolve; });
    const writes: string[] = [];
    const controller = createProjectController({ writeText: async text => {
        if (text === 'check') {
            started();
            await waiting;
        }
        writes.push(text);
    } });
    const project = {
        readGallery: async () => { return { ...gallery, state: { codepoints: { check: 1, next: 2 }, batches: {} } }; },
        isAvailable: async () => { return true; }
    };
    controller.select(project);
    const data = await controller.request(project, { type: 'load' });
    assert.ok(typeof data === 'object' && 'revision' in data);
    const copy = (iconId: string) => { return controller.request(project, { type: 'copy', iconId, revision: data.revision }); };
    const first = copy('check');
    await ready;
    const second = copy('next');
    await new Promise(resolve => { setImmediate(resolve); });
    assert.deepEqual(writes, []);
    release();
    await Promise.all([first, second]);
    assert.deepEqual(writes, ['check', 'next']);
});

test('only one visible gallery browses, including when the editor is split', () => {
    for (const isEditorVisible of [true, false]) {
        const sidebar = galleryVisibility(true, true, isEditorVisible);
        const editor = galleryVisibility(false, isEditorVisible, isEditorVisible);
        assert.equal(sidebar.isCollapsed, isEditorVisible);
        assert.equal(sidebar.canBrowse, !isEditorVisible);
        assert.equal(editor.canBrowse, isEditorVisible);
        assert.equal(editor.isCollapsed, false);
        assert.equal(galleryVisibility(true, false, isEditorVisible).canBrowse, false);
    }
});

test('a collapsed view cannot complete a copy after project availability resolves', async () => {
    const { controller, project, load, written } = fixture();
    const revision = await load();
    let isVisible = true;
    const copy = controller.request(project, { type: 'copy', revision, iconId: 'check' }, () => { return isVisible; });
    isVisible = false;
    assert.deepEqual(await copy, { code: 'stale-copy' });
    assert.deepEqual(written, []);
});

test('a missing config invalidates a cached handoff until the next verified read', async () => {
    const { controller, project, load, copy } = fixture();
    const revision = await load();
    project.isAvailable = async () => { return false; };
    await assert.rejects(controller.request(project, { type: 'snapshot' }), /unavailable/);
    project.isAvailable = async () => { return true; };
    assert.deepEqual(await copy(revision), { code: 'stale-copy' });
    assert.equal(await copy(await load()), 'check');
});

test('the Icons toolbar keeps browsing available in restricted mode and gates project edits', async () => {
    const manifest = JSON.parse(await readFile(resolve(__dirname, '../../../extensions/vscode/package.json'), 'utf8'));
    const { commands, menus } = manifest.contributes;
    const primary: string[] = [];
    for (const item of menus['view/title']) {
        const command = commands.find((entry: { command: string }) => { return entry.command === item.command; });
        assert.ok(command.title);
        assert.match(command.enablement, /!reSvg\.locked/);
        assert.match(item.when, /view == reSvg\.galleryView && reSvg\.hasProject/);
        const needsTrust = !['reSvg.refresh', 'reSvg.openGallery'].includes(item.command);
        assert.equal(item.when.includes('isWorkspaceTrusted'), needsTrust);
        assert.equal(command.enablement.includes('isWorkspaceTrusted'), needsTrust);
        const needsPackage = ['reSvg.generate', 'reSvg.settings'].includes(item.command);
        assert.equal(item.when.includes('!reSvg.needsSetup'), needsPackage);
        assert.equal(command.enablement.includes('!reSvg.needsSetup'), needsPackage);
        if (item.group.startsWith('navigation')) {
            assert.ok(command.icon);
            primary.push(item.command);
        }
    }
    assert.deepEqual(primary, ['reSvg.openGallery', 'reSvg.refresh', 'reSvg.settings']);
    const overflow = menus['view/title'].filter((item: { group: string }) => { return !item.group.startsWith('navigation'); });
    assert.deepEqual(overflow.map((item: { command: string }) => { return item.command; }), ['reSvg.generate']);
    assert.ok(commands.some((entry: { command: string }) => { return entry.command === 'reSvg.setup'; }));
});
