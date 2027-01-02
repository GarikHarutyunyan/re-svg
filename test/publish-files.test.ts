import assert from 'node:assert/strict';
import nodeFs, { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import { importUploads, type IUpload } from '../src/gallery/server/gallery-import';
import { resolveGenerationConfig } from '../src/config/generation-config';
import { generateIconFont } from '../src/index';
import { publishFiles } from '../src/filesystem/publish-files';
import { withProjectWrite } from '../src/filesystem/project-write';

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';

async function fixture(t: TestContext) {
    const directory = await fs.mkdtemp(join(tmpdir(), 're-svg-publish-'));
    t.after(() => { return fs.rm(directory, { recursive: true, force: true }); });
    const inputDir = join(directory, 'input');
    const outputDir = join(directory, 'output');
    const config = resolveGenerationConfig({
        inputDir, outputDir, name: 'test', codepointsFile: join(directory, 'slots.json'),
        reactComponent: join(directory, 'Icon.tsx')
    });
    await fs.mkdir(join(inputDir, 'actions'), { recursive: true });
    await fs.writeFile(join(inputDir, 'actions', 'check.svg'), svg);
    await generateIconFont(config);
    const files = [config.codepointsFile!, config.reactComponent!, ...[
        'test.woff2', 'test.css', 'test.icon-data.ts', '.re-svg/test/gallery.json', '.re-svg/test/assets.json'
    ].map(name => { return join(outputDir, name); })];

    const snapshot = () => { return Promise.all(files.map(path => { return fs.readFile(path); })); };

    const upload = <T>(batch: IUpload[], refresh: () => Promise<T>, isCurrent = async () => true) => {
        return withProjectWrite(directory, verify => importUploads(config, batch, refresh, isCurrent, verify));
    };
    return { config, snapshot, files, upload };
}

test('a late destination conflict prevents earlier writes and duplicates are rejected', async t => {
    const { config } = await fixture(t);
    const path = join(config.inputDir, 'fresh.svg');
    const first = { path, after: svg };
    const finish = async () => {};

    await assert.rejects(publishFiles([first, { path: config.reactComponent!, after: 'replace' }], finish), /conflicting/);
    await assert.rejects(publishFiles([first, first], finish), /conflicting/);
    await assert.rejects(fs.stat(path), { code: 'ENOENT' });
});

test('a late mapping edit rolls back assets even when the mapping needed no write', async t => {
    const { files, snapshot } = await fixture(t);
    const before = await snapshot();
    const external = Buffer.from('{"check":61698}');
    await assert.rejects(publishFiles([
        { path: await fs.realpath(files[0]), isLockedMapping: true, before: before[0], after: before[0] },
        { path: files[2], before: before[2], after: 'updated font' }
    ], async () => {
        assert.equal(await fs.readFile(files[2], 'utf8'), 'updated font');
        await fs.writeFile(files[0], external);
    }), /Codepoint mapping changed during publication/);
    assert.deepEqual(await snapshot(), [external, ...before.slice(1)]);
});

test('a late mapping edit during gallery refresh survives import rollback', async t => {
    const { config, files, snapshot, upload } = await fixture(t);
    const before = await snapshot();
    const external = Buffer.from('{"check":61698}');
    await assert.rejects(upload([{ original: 'extra.svg', name: 'extra', svg }], async () => {
        assert.notDeepEqual(await fs.readFile(files[0]), before[0]);
        await fs.writeFile(files[0], external);
    }), /Codepoint mapping changed during publication/);
    assert.deepEqual(await snapshot(), [external, ...before.slice(1)]);
    await assert.rejects(fs.access(join(config.inputDir, 'extra.svg')), { code: 'ENOENT' });
});

test('gallery refresh failure restores every file, releases locks and permits retry', async t => {
    const { config, snapshot, upload } = await fixture(t);
    await fs.writeFile(config.reactComponent!, 'edited wrapper');
    const before = await snapshot();
    const batch = ['one', 'two'].map(name => {
        return { original: name + '.svg', name, svg: svg.replace('24 24', '48 48') };
    });
    const stale = await upload(batch, async () => { return 'unexpected'; }, async () => { return false; });
    assert.equal(stale, undefined);
    assert.deepEqual(await snapshot(), before);
    await assert.rejects(upload(batch, async () => {
        assert.notDeepEqual(await snapshot(), before);
        throw new Error('refresh failed');
    }), /refresh failed/);
    assert.deepEqual(await snapshot(), before);
    assert.deepEqual((await fs.readdir(config.inputDir)).sort(), ['.re-svg', 'actions']);
    const imported = await upload(batch, async () => { return 'ok'; });
    assert.equal(imported?.result, 'ok');
    await generateIconFont(config);
    const slots = JSON.parse(await fs.readFile(config.codepointsFile!, 'utf8'));
    assert.equal(slots['actions-check'], 0xf101);
    assert.deepEqual(Object.keys(slots).sort(), ['actions-check', 'one', 'two']);
    assert.equal(await fs.readFile(config.reactComponent!, 'utf8'), 'edited wrapper');
});

for (const target of ['test.icon-data.ts', 'gallery.json', 'assets.json']) {
    test('generation rolls back a failed replacement of ' + target, async t => {
        const { config, snapshot } = await fixture(t);
        const before = await snapshot();
        await fs.writeFile(join(config.inputDir, 'two.svg'), svg);
        const rename = fs.rename;
        const mock = t.mock.method(fs, 'rename', async (from: string, to: string) => {
            if (to.endsWith(target)) {
                throw new Error('write interrupted');
            }

            return rename(from, to);
        });
        await assert.rejects(generateIconFont(config), /write interrupted/);
        mock.mock.restore();
        assert.deepEqual(await snapshot(), before);
        await generateIconFont(config);
    });
}

test('losing ownership during import refresh restores the entire batch and keeps the replacement lock', async t => {
    const { config, snapshot, upload } = await fixture(t);
    const before = await snapshot();
    const lock = config.codepointsFile + '.lock';
    await assert.rejects(upload([{ original: 'extra.svg', name: 'extra', svg }], async () => {
        await fs.rename(lock, lock + '.old');
        await fs.writeFile(lock, 'replacement', { flag: 'wx' });
    }), /Lock owner changed/);
    assert.deepEqual(await snapshot(), before);
    await assert.rejects(fs.access(join(config.inputDir, 'extra.svg')), { code: 'ENOENT' });
    assert.equal(await fs.readFile(lock, 'utf8'), 'replacement');
});

for (const failure of ['startup', 'runtime', 'transient']) {
    test('rollback requires a working monitor for each replacement (' + failure + ')', async t => {
        const { files, snapshot } = await fixture(t);
        const before = await snapshot();
        // Publication resolves existing destinations, including Windows temporary directory aliases.
        const [mappingPath, cssPath] = await Promise.all([fs.realpath(files[0]), fs.realpath(files[2])]);
        const watch = nodeFs.watch;
        const retained: string[] = [];
        let attempts = 0;
        t.mock.method(nodeFs, 'watch', (...args: Parameters<typeof watch>) => {
            if (++attempts === 1 || (failure === 'transient' && attempts > 2)) {
                return watch(...args);
            }
            retained.push(String(args[0]));
            const error = new Error('Monitor unavailable');
            if (failure !== 'runtime') {
                throw error;
            }
            const monitor = watch(...args);
            queueMicrotask(() => monitor.emit('error', error));
            return monitor;
        });

        const changes = [0, 2].map(index => ({ path: files[index], before: before[index], after: 'updated' }));
        await assert.rejects(publishFiles(changes, async () => assert.fail('unexpected commit')), error => {
            assert.ok(error instanceof Error);
            assert.match(error.message, /Monitor unavailable/);
            assert.ok(error.message.includes(cssPath));
            for (const path of retained) {
                assert.ok(error.message.includes(path));
            }
            if (failure !== 'transient') {
                assert.match(error.message, /could not be restored/);
                assert.ok(error.message.includes(mappingPath));
            }
            return true;
        });
        assert.equal(await fs.readFile(retained[0], 'utf8'), 'updated');
        if (failure === 'transient') {
            assert.deepEqual(await snapshot(), before);
        } else {
            assert.deepEqual(await fs.readFile(retained[1]), before[0]);
            assert.equal(await fs.readFile(files[0], 'utf8'), 'updated');
            assert.deepEqual(await fs.readFile(files[2]), before[2]);
        }
    });
}

test('rollback restores deleted assets and preserves intervening edits while reporting the conflict', async t => {
    const { config } = await fixture(t);
    const path = join(config.outputDir, 'test.css');
    const before = await fs.readFile(path);
    const source = join(config.inputDir, 'new.svg');
    await assert.rejects(publishFiles([{ path, before }, { path: source, after: svg }], async () => {
        await fs.writeFile(source, 'external edit');
        throw new Error('refresh failed');
    }), /could not be restored.*refresh failed.*File changed/);
    assert.deepEqual(await fs.readFile(path), before);
    assert.equal(await fs.readFile(source, 'utf8'), 'external edit');
});

test('rollback preserves identical replacements of both new and updated files after lock loss', async t => {
    const { config } = await fixture(t);
    const added = join(config.inputDir, 'added.svg');
    const updated = join(config.inputDir, 'updated.svg');
    const untouched = join(config.inputDir, 'undo.svg');
    const lock = join(config.inputDir, '.re-svg/.project.lock');
    await fs.writeFile(updated, 'old');
    const changes = [
        { path: added, after: svg },
        { path: updated, before: Buffer.from('old'), after: svg },
        { path: untouched, after: svg }
    ];
    await assert.rejects(withProjectWrite(config.inputDir, verify => publishFiles(changes, async () => {
        await fs.rename(lock, lock + '.previous');
        await fs.mkdir(join(lock, 'other-owner'), { recursive: true });
        for (const path of [added, updated]) {
            await fs.rename(path, path + '.previous');
            await fs.writeFile(path, svg, { flag: 'wx' });
        }
    }, verify)), /could not be restored.*Lock owner changed.*File replaced.*updated\.svg.*File replaced.*added\.svg/);
    assert.equal(await fs.readFile(added, 'utf8'), svg);
    assert.equal(await fs.readFile(updated, 'utf8'), svg);
    await assert.rejects(fs.access(untouched), { code: 'ENOENT' });
    assert.deepEqual(await fs.readdir(lock), ['other-owner']);
});

test('new files resume short writes and stop when the filesystem makes no progress', async t => {
    const { config } = await fixture(t);
    const path = join(config.inputDir, 'short.svg');
    const stalled = join(config.inputDir, 'stalled.svg');
    const open = fs.open;
    const mock = t.mock.method(fs, 'open', async (target: string, flags: string) => {
        const file = await open(target, flags);
        const write = file.write.bind(file);
        t.mock.method(file, 'write', (buffer: Buffer, offset: number, length: number) => {
            return write(buffer, offset, target === stalled ? 0 : Math.min(16, length));
        });
        return file;
    });
    await publishFiles([{ path, after: svg }], async () => {});
    await assert.rejects(publishFiles([{ path: stalled, after: svg }], async () => {}), /Could not finish writing/);
    mock.mock.restore();
    assert.equal(await fs.readFile(path, 'utf8'), svg);
    await assert.rejects(fs.access(stalled), { code: 'ENOENT' });
});

for (const scenario of ['partial write', 'edited file', 'prefix edit', 'replacement', 'identical replacement']) {
    test('failed creation cleans up only its own bytes (' + scenario + ')', async t => {
        const { config } = await fixture(t);
        const path = join(config.inputDir, 'new.svg');
        const open = fs.open;
        const external = scenario === 'identical replacement' ? svg.slice(0, 10) :
            scenario === 'prefix edit' ? svg.slice(0, 4) : 'independent edit';
        const mock = t.mock.method(fs, 'open', async (target: string, flags: string) => {
            const file = await open(target, flags);
            if (target === path) {
                const write = file.write.bind(file);
                t.mock.method(file, 'write', async (buffer: Buffer, offset: number) => {
                    if (!offset) {
                        return write(buffer, 0, 10);
                    }
                    if (scenario !== 'partial write') {
                        if (scenario.endsWith('replacement')) {
                            await fs.rename(path, path + '.previous');
                        }
                        await fs.writeFile(path, external);
                    }
                    throw new Error('disk full');
                });
            }
            return file;
        });
        const result = publishFiles([{ path, after: svg }], async () => {});
        await assert.rejects(result, scenario === 'partial write' ? /disk full/ : /disk full.*could not safely remove.*new\.svg/);
        mock.mock.restore();
        if (scenario === 'partial write') {
            await assert.rejects(fs.access(path), { code: 'ENOENT' });
        } else {
            assert.equal(await fs.readFile(path, 'utf8'), external);
        }
    });
}

test('an interrupted new source write removes only the partial batch', async t => {
    const { config, snapshot, upload } = await fixture(t);
    const before = await snapshot();
    const open = fs.open;
    const mock = t.mock.method(fs, 'open', async (path: string, flags: string) => {
        const handle = await open(path, flags);

        if (path === join(config.inputDir, 'two.svg')) {
            t.mock.method(handle, 'write', async () => { throw new Error('disk full'); });
        }

        return handle;
    });
    const uploads = ['one', 'two'].map(name => { return { original: name + '.svg', name, svg }; });
    await assert.rejects(upload(uploads, async () => {}), /disk full/);
    mock.mock.restore();
    assert.deepEqual((await fs.readdir(config.inputDir)).sort(), ['.re-svg', 'actions']);
    assert.deepEqual(await snapshot(), before);
});
