import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import nodeFs, { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import { withProjectWrite, WriteConflict } from '../src/filesystem/project-write';
import { replaceFile } from '../src/filesystem/atomic-file';
import { publishFiles } from '../src/filesystem/publish-files';
import { resolveGenerationConfig } from '../src/config/generation-config';
import { generateProject, withGenerationLocks } from '../src/generator/generation';
import { generateIconFont } from '../src/index';

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';

async function project(t: TestContext) {
    // Match the canonical mapping path even when Windows abbreviates the temp directory.
    const root = await fs.mkdtemp(join(await fs.realpath(tmpdir()), 're-svg-write-'));
    t.after(() => fs.rm(root, { recursive: true, force: true, maxRetries: 5 }));
    const inputDir = join(root, 'icons');
    await fs.mkdir(inputDir);
    await fs.writeFile(join(inputDir, 'base.svg'), svg);
    return { root, config: { inputDir, outputDir: join(root, 'out') } };
}

test('publication validates the mapping snapshot even when every icon already has a codepoint', async t => {
    const { root, config } = await project(t);
    const mapping = join(root, 'mapping.json');
    const original = '{"base":61697}';
    await fs.writeFile(mapping, original);
    const read = fs.readFile;
    let hasRedirected = false;
    t.mock.method(fs, 'readFile', async (file: string, options: BufferEncoding) => {
        // Only the planning read sees the other directory's mapping.
        if (file === mapping && !hasRedirected) {
            hasRedirected = true;
            return Buffer.from('{"base":61698}');
        }
        return read(file, options);
    });

    const generate = () => generateIconFont({ ...config, codepointsFile: mapping });
    await assert.rejects(generate(), /File changed or conflicting destination.*mapping\.json/);
    const gallery = join(config.outputDir, '.re-svg/re-svg-icons/gallery.json');
    await assert.rejects(fs.access(gallery), { code: 'ENOENT' });
    assert.equal(await read(mapping, 'utf8'), original);

    await generate();
    assert.equal(JSON.parse(await read(gallery, 'utf8')).codepoints.base, 61697);
    assert.equal(await read(mapping, 'utf8'), original);
});

for (const phase of ['read', 'publication', 'parent resolution']) {
    test('a temporary mapping redirect cannot change the locked destination during ' + phase, async t => {
        const { root, config } = await project(t);
        const original = join(root, 'original');
        const other = join(root, 'other');
        const alias = join(root, 'alias');
        const mapping = (directory: string) => join(directory, 'mapping.json');
        for (const directory of [original, other]) {
            await fs.mkdir(directory);
            await fs.writeFile(mapping(directory), '{}');
        }
        await fs.mkdir(mapping(other) + '.lock');
        const redirect = async (directory: string) => {
            await fs.unlink(alias);
            await fs.symlink(directory, alias, 'junction');
        };
        await fs.symlink(original, alias, 'junction');
        const locked = await fs.realpath(mapping(original));
        const realpath = fs.realpath;
        let resolutions = 0;
        t.mock.method(fs, 'realpath', async (file: string) => {
            if (phase === 'parent resolution' && file === locked) {
                // Redirect the locked directory only while publication selects its destination.
                const held = join(root, 'held');
                await fs.rename(original, held);
                await fs.symlink(other, original, 'junction');
                try {
                    return await realpath(file);
                } finally {
                    await fs.unlink(original);
                    await fs.rename(held, original);
                }
            }
            if (file !== mapping(alias)) {
                return realpath(file);
            }
            resolutions++;
            if (phase === 'publication' && resolutions === 2) {
                await redirect(other);
                const redirected = await realpath(file);
                await redirect(original);
                return redirected;
            }
            const target = await realpath(file);
            if (phase === 'read' && resolutions === 1) {
                await redirect(other);
            }
            return target;
        });
        const read = fs.readFile;
        let firstRead = '';
        t.mock.method(fs, 'readFile', async (file: string, options: BufferEncoding) => {
            const bytes = await read(file, options);
            if (!firstRead && (file === locked || file === mapping(alias))) {
                firstRead = file;
                if (phase === 'read') {
                    await redirect(original);
                }
            }
            return bytes;
        });

        const save = generateIconFont({ ...config, codepointsFile: mapping(alias), assetTypes: [] });
        if (phase !== 'read') {
            await assert.rejects(save, /mapping target changed/);
            assert.equal(await read(locked, 'utf8'), '{}');
        } else {
            await save;
            assert.match(await read(locked, 'utf8'), /"base"/);
        }
        assert.equal(firstRead, locked);
        assert.equal(await read(mapping(other), 'utf8'), '{}');
    });
}

test('independent projects share the mapping lock through a file symlink and reject redirection', async t => {
    const first = await project(t);
    const second = await project(t);
    const mapping = join(first.root, 'mapping.json');
    const alias = join(second.root, 'alias.json');
    const other = join(second.root, 'other.json');
    await fs.writeFile(mapping, '{}');
    await fs.writeFile(other, '{}');
    try {
        await fs.symlink(mapping, alias, 'file');
    } catch (error) {
        if (process.platform !== 'win32' || (error as NodeJS.ErrnoException).code !== 'EPERM') {
            throw error;
        }
        return t.skip('Creating file symlinks requires Windows Developer Mode or additional privileges.');
    }

    const config = resolveGenerationConfig({ ...second.config, codepointsFile: alias });
    await withProjectWrite(config.inputDir, verify => withGenerationLocks(config, verify, async check => {
        await check();
        await assert.rejects(generateIconFont({ ...first.config, codepointsFile: mapping }), /Codepoint mapping is locked/);
        await fs.unlink(alias);
        await fs.symlink(other, alias, 'file');
        await assert.rejects(check(), /Codepoint mapping target changed/);
    }));
    await assert.rejects(fs.access(mapping + '.lock'), { code: 'ENOENT' });
    assert.equal(await fs.readFile(mapping, 'utf8'), '{}');
    assert.equal(await fs.readFile(other, 'utf8'), '{}');
});

test('configless CLI and direct API use their own roots while another project can generate', async t => {
    const { root, config } = await project(t);
    const other = await project(t);
    await withProjectWrite(root, async () => {
        const run = spawnSync(process.execPath, [join(__dirname, '../src/cli.js'), '-i', 'icons', '-o', 'out'], {
            cwd: root, encoding: 'utf8'
        });
        assert.equal(run.status, 1);
        assert.match(run.stderr, /Project is locked/);
        await withProjectWrite(config.inputDir, async () => {
            await assert.rejects(generateIconFont(config), WriteConflict);
            await generateIconFont(other.config);
            await fs.access(join(other.config.outputDir, 're-svg-icons.css'));
        });
        await assert.rejects(fs.access(config.outputDir), { code: 'ENOENT' });
    });
    await generateIconFont(config);
    await fs.access(join(config.outputDir, 're-svg-icons.css'));
});

test('two writers that pass the initial check cannot both enter the project lock', async t => {
    const { root } = await project(t);
    const path = join(await fs.realpath(root), '.re-svg/.project.lock');
    const rename = fs.rename;
    let firstStage: string | undefined;
    const mock = t.mock.method(fs, 'rename', async (from: string, to: string) => {
        if (to !== path) {
            return rename(from, to);
        }
        assert.equal((await fs.readdir(from)).length, 1);
        if (!firstStage) {
            firstStage = from;
            // Both writers must reach rename before either publishes its marker.
            await assert.rejects(withProjectWrite(root, async () => assert.fail('Second writer entered')), WriteConflict);
            assert.equal((await fs.readdir(path)).length, 1);
            return;
        }
        await rename(firstStage, to);
        return rename(from, to);
    });
    await withProjectWrite(root, verify => verify());
    mock.mock.restore();
    assert.ok(firstStage);
    assert.deepEqual(await fs.readdir(join(root, '.re-svg')), []);
});

test('a lock replaced during acquisition stops the writer before its callback runs', async t => {
    const { root } = await project(t);
    const path = join(await fs.realpath(root), '.re-svg/.project.lock');
    const rename = fs.rename;
    const mock = t.mock.method(fs, 'rename', async (from: string, to: string) => {
        await rename(from, to);
        if (to === path) {
            await rename(path, path + '.previous');
            await fs.mkdir(join(path, 'other-owner'), { recursive: true });
        }
    });
    let hasEntered = false;
    await assert.rejects(withProjectWrite(root, async () => { hasEntered = true; }), WriteConflict);
    mock.mock.restore();
    assert.equal(hasEntered, false);
    assert.deepEqual(await fs.readdir(path), ['other-owner']);
});

test('a failed write releases its lock and a replacement owner keeps theirs', async t => {
    const { root } = await project(t);
    const path = join(root, '.re-svg/.project.lock');
    await assert.rejects(withProjectWrite(root, async () => { throw new Error('failed'); }), /failed/);
    await assert.rejects(withProjectWrite(root, async () => {
        await fs.rename(path, path + '.old');
        await fs.writeFile(path, 'other owner', { flag: 'wx' });
    }), /Lock owner changed/);
    assert.equal(await fs.readFile(path, 'utf8'), 'other owner');
});

test('a replacement between the final ownership check and removal keeps its lock', async t => {
    const { root } = await project(t);
    const path = join(await fs.realpath(root), '.re-svg/.project.lock');
    const remove = fs.rmdir;
    const mock = t.mock.method(fs, 'rmdir', async (target: string) => {
        if (target.startsWith(path) && target !== path) {
            await fs.rename(path, path + '.previous');
            await fs.mkdir(join(path, 'new-owner'), { recursive: true });
        }
        return remove(target);
    });
    await assert.rejects(withProjectWrite(root, async () => {}), WriteConflict);
    mock.mock.restore();
    assert.deepEqual(await fs.readdir(path), ['new-owner']);
    await assert.rejects(withProjectWrite(root, async () => assert.fail()), /Project is locked/);
});

test('a copy of the original lock marker does not establish ownership', async t => {
    const { root } = await project(t);
    const path = join(root, '.re-svg/.project.lock');
    await assert.rejects(withProjectWrite(root, async verify => {
        await fs.rename(path, path + '.original');
        await fs.cp(path + '.original', path, { recursive: true });
        await verify();
        assert.fail('Accepted a copied lock');
    }), WriteConflict);
    assert.deepEqual(await fs.readdir(path), await fs.readdir(path + '.original'));
});

test('a cleanup conflict retains the original operation error and both diagnostics', async t => {
    const { root } = await project(t);
    const path = join(root, '.re-svg/.project.lock');
    const failure = new Error('Rollback failed for edited mapping');
    await assert.rejects(withProjectWrite(root, async () => {
        await fs.rename(path, path + '.previous');
        await fs.writeFile(path, 'replacement', { flag: 'wx' });
        throw failure;
    }), error => {
        assert.ok(error instanceof AggregateError);
        assert.equal(error.errors[0], failure);
        assert.ok(error.errors[1] instanceof WriteConflict);
        assert.match(error.message, /Rollback failed for edited mapping.*Lock owner changed/);
        return true;
    });
    assert.equal(await fs.readFile(path, 'utf8'), 'replacement');
});

test('a config replacement checks ownership after staging and discards its temporary file on conflict', async t => {
    const { root } = await project(t);
    const path = join(root, 're-svg.config.json');
    const lock = join(root, '.re-svg/.project.lock');
    await fs.writeFile(path, '{}');
    await assert.rejects(withProjectWrite(root, verify => replaceFile(path, '{"name":"new"}', async () => {
        assert.ok((await fs.readdir(root)).some(file => file.endsWith('.tmp')));
        await fs.rename(lock, lock + '.old');
        await verify();
    })), WriteConflict);
    assert.equal(await fs.readFile(path, 'utf8'), '{}');
    assert.deepEqual((await fs.readdir(root)).sort(), ['.re-svg', 'icons', 're-svg.config.json']);
});

test('losing the project lock while validating staged bytes prevents the rename', async t => {
    const { root } = await project(t);
    const path = join(root, 're-svg.config.json');
    const lock = join(root, '.re-svg/.project.lock');
    await fs.writeFile(path, 'original');
    const read = fs.readFile;
    let hasSwapped = false;
    const mock = t.mock.method(fs, 'readFile', async (file: string, ...args: unknown[]) => {
        const bytes = await Reflect.apply(read, fs, [file, ...args]);
        if (!hasSwapped && file.endsWith('.tmp')) {
            hasSwapped = true;
            await fs.rename(lock, lock + '.previous');
            await fs.mkdir(join(lock, 'new-owner'), { recursive: true });
        }
        return bytes;
    });
    await assert.rejects(withProjectWrite(root, verify => replaceFile(path, 'draft', verify)), WriteConflict);
    mock.mock.restore();
    assert.equal(hasSwapped, true);
    assert.equal(await fs.readFile(path, 'utf8'), 'original');
    assert.deepEqual(await fs.readdir(lock), ['new-owner']);
    assert.deepEqual((await fs.readdir(root)).sort(), ['.re-svg', 'icons', 're-svg.config.json']);
});

function freezeWriteTimestamps(t: TestContext) {
    // Some filesystems report the same timestamps for two writes within one clock tick.
    const lstat = fs.lstat;
    t.mock.method(fs, 'lstat', async (file: string, options: { bigint: true }) => {
        const entry = await lstat(file, options);
        if (options?.bigint) {
            entry.mtimeNs = 1n;
            entry.ctimeNs = 1n;
        }
        return entry;
    });
}

test('same-size edits with unchanged timestamps cannot be published', async t => {
    const { root } = await project(t);
    const path = join(root, 'target.css');
    await fs.writeFile(path, 'original');
    freezeWriteTimestamps(t);
    let staged = '';
    await assert.rejects(withProjectWrite(root, verify => replaceFile(path, 'intended', async () => {
        staged = join(root, (await fs.readdir(root)).find(file => file.endsWith('.tmp'))!);
        await fs.writeFile(staged, 'external');
        await verify();
    })), /File changed.*\.tmp/);
    assert.equal(await fs.readFile(path, 'utf8'), 'original');
    assert.equal(await fs.readFile(staged, 'utf8'), 'external');
});

for (const edited of ['destination', 'staged file']) {
    test('rollback stops on monitor failure and preserves the edited ' + edited, async t => {
        const { root } = await project(t);
        const path = join(await fs.realpath(root), 'target.css');
        const before = Buffer.from('original');
        await fs.writeFile(path, before);
        let staged = '';
        const save = publishFiles([{ path, before, after: 'intended' }], async () => {
            freezeWriteTimestamps(t);
            const monitor = Object.assign(new EventEmitter(), { close() {} });
            t.mock.method(nodeFs, 'watch', (file: string) => {
                staged = file;
                return monitor;
            });
            const read = fs.readFile;
            let hasReadStage = false;
            let hasEdited = false;
            t.mock.method(fs, 'readFile', async (file: string, options: BufferEncoding) => {
                const bytes = await read(file, options);
                if (file === staged) {
                    hasReadStage = true;
                } else if (file === path && hasReadStage && !hasEdited) {
                    hasEdited = true;
                    // Lose monitoring during the last destination check, after both reads.
                    monitor.emit('error', new Error('Monitor stopped'));
                    await fs.writeFile(edited === 'destination' ? path : staged, 'external');
                }
                return bytes;
            });
            throw new Error('Refresh failed');
        });

        await assert.rejects(save, error => {
            assert.ok(error instanceof Error);
            assert.match(error.message, /could not be restored.*Refresh failed/);
            assert.match(error.message, /Monitor stopped/);
            assert.ok(error.message.includes(path) && error.message.includes(staged));
            return true;
        });
        assert.equal(await fs.readFile(path, 'utf8'), edited === 'destination' ? 'external' : 'intended');
        assert.equal(await fs.readFile(staged, 'utf8'), edited === 'staged file' ? 'external' : 'original');
    });
}

for (const event of ['change', 'error', 'error with size change']) {
    for (const pass of [1, 2]) {
        test('failed verification preserves edits during cleanup (' + event + ', pass ' + pass + ')', async t => {
            const { root } = await project(t);
            const path = join(root, 'target.css');
            await fs.writeFile(path, 'original');
            freezeWriteTimestamps(t);

            const external = event === 'error with size change' ? 'longer external edit' : 'external';
            let staged = '';
            let checks = 0;
            let isClosed = false;
            const monitor = Object.assign(new EventEmitter(), { close() { isClosed = true; } });
            t.mock.method(nodeFs, 'watch', (file: string, options: unknown, listener: () => void) => {
                staged = file;
                return monitor.on('change', listener);
            });
            const read = fs.readFile;
            t.mock.method(fs, 'readFile', async (file: string) => {
                const bytes = await read(file);
                if (checks === pass && file.endsWith('.tmp')) {
                    if (event !== 'change') {
                        monitor.emit('error', new Error('Monitor stopped'));
                    }
                    await fs.writeFile(file, external);
                    if (event === 'change') {
                        monitor.emit('change');
                    }
                }
                return bytes;
            });

            await assert.rejects(replaceFile(path, 'intended', async () => {
                if (++checks === pass) {
                    throw new WriteConflict('Lock lost');
                }
            }), error => {
                assert.ok(error instanceof AggregateError);
                assert.match(error.message, /Lock lost.*could not safely remove/);
                assert.ok(error.message.includes(staged));
                if (event !== 'change') {
                    assert.ok(error.message.includes(path));
                    assert.match(error.message, /Monitor stopped/);
                }
                if (event !== 'error') {
                    assert.match(error.message, /File changed/);
                }
                return true;
            });
            assert.ok(isClosed);
            assert.equal(await read(path, 'utf8'), 'original');
            assert.equal(await read(staged, 'utf8'), external);
        });
    }
}

for (const scenario of ['success', 'same-size edit', 'monitor error', 'startup failure', 'lost lock']) {
    test('temporary file monitoring during final verification (' + scenario + ')', async t => {
        const { root } = await project(t);
        const path = join(root, 'target.css');
        await fs.writeFile(path, 'original');
        freezeWriteTimestamps(t);

        let staged = '';
        let closes = 0;
        const monitor = Object.assign(new EventEmitter(), { close() { closes++; } });
        t.mock.method(nodeFs, 'watch', (file: string, options: { persistent: boolean }, listener: () => void) => {
            assert.equal(staged, '');
            assert.match(file, /\.re-svg-[\da-f-]+\.tmp$/);
            assert.equal(options.persistent, false);
            staged = file;
            if (scenario === 'startup failure') {
                throw new Error('Monitor unavailable');
            }
            return monitor.on('change', listener);
        });
        let checks = 0;
        const save = replaceFile(path, 'intended', async () => {
            if (++checks === 1) {
                return;
            }
            if (scenario === 'same-size edit') {
                await fs.writeFile(staged, 'external');
                monitor.emit('change');
            } else if (scenario === 'monitor error') {
                monitor.emit('error', new Error('Monitor stopped'));
            } else if (scenario === 'lost lock') {
                throw new WriteConflict('Lock lost');
            }
        });

        if (scenario === 'success') {
            await save;
        } else {
            const reason = scenario === 'same-size edit' ? /File changed/ :
                scenario === 'lost lock' ? /Lock lost/ : /Monitor (stopped|unavailable)/;
            await assert.rejects(save, reason);
        }
        assert.equal(closes, scenario === 'startup failure' ? 0 : 1);
        assert.equal(await fs.readFile(path, 'utf8'), scenario === 'success' ? 'intended' : 'original');
        if (scenario === 'same-size edit') {
            assert.equal(await fs.readFile(staged, 'utf8'), 'external');
        } else if (scenario === 'monitor error' || scenario === 'startup failure') {
            assert.equal(await fs.readFile(staged, 'utf8'), 'intended');
        } else {
            await assert.rejects(fs.access(staged), { code: 'ENOENT' });
        }
    });
}

for (const change of ['edited', 'replaced', 'replaced with identical bytes']) {
    test('publication preserves a staged file that was ' + change, async t => {
        const { root } = await project(t);
        const path = join(root, 'target.css');
        await fs.writeFile(path, 'original');
        const external = change === 'replaced with identical bytes' ? 'intended' : 'external edit';
        let staged = '';
        await assert.rejects(replaceFile(path, 'intended', async () => {
            staged = join(root, (await fs.readdir(root)).find(file => file.endsWith('.tmp'))!);
            if (change.startsWith('replaced')) {
                await fs.rename(staged, staged + '.original');
            }
            await fs.writeFile(staged, external);
        }), /File (changed|replaced).*\.tmp/);
        assert.equal(await fs.readFile(path, 'utf8'), 'original');
        assert.equal(await fs.readFile(staged, 'utf8'), external);
    });
}

test('failed verification keeps the replacement temporary file and reports both errors', async t => {
    const { root } = await project(t);
    const path = join(root, 'target.css');
    const failure = new Error('Verification failed');
    let staged = '';
    await assert.rejects(replaceFile(path, 'intended', async () => {
        staged = join(root, (await fs.readdir(root)).find(file => file.endsWith('.tmp'))!);
        await fs.rename(staged, staged + '.original');
        await fs.writeFile(staged, 'another writer');
        throw failure;
    }), error => {
        assert.ok(error instanceof AggregateError);
        assert.equal(error.errors[0], failure);
        assert.match(error.errors[1].message, /File replaced/);
        assert.match(error.message, /Verification failed.*could not safely remove.*\.tmp/);
        return true;
    });
    assert.equal(await fs.readFile(staged, 'utf8'), 'another writer');
    await assert.rejects(fs.access(path), { code: 'ENOENT' });
});

test('a temporary write and close failure retain both errors and discard only the owned file', async t => {
    const { root } = await project(t);
    const path = join(root, 'target.css');
    const open = fs.open;
    const mock = t.mock.method(fs, 'open', async (name: string, flags: string) => {
        const file = await open(name, flags);
        const close = file.close.bind(file);
        t.mock.method(file, 'write', async () => { throw new Error('Write failed'); });
        t.mock.method(file, 'close', async () => {
            await close();
            throw new Error('Close failed');
        });
        return file;
    });
    await assert.rejects(replaceFile(path, 'intended'), /Write failed.*Close failed/);
    mock.mock.restore();
    assert.deepEqual(await fs.readdir(root), ['icons']);
});

test('successful publication leaves a subsequently reused staging path alone', async t => {
    const { root } = await project(t);
    const path = join(root, 'target.css');
    const rename = fs.rename;
    let staged = '';
    const mock = t.mock.method(fs, 'rename', async (from: string, to: string) => {
        await rename(from, to);
        staged = from;
        await fs.writeFile(from, 'new file', { flag: 'wx' });
    });
    await replaceFile(path, 'intended');
    mock.mock.restore();
    assert.equal(await fs.readFile(path, 'utf8'), 'intended');
    assert.equal(await fs.readFile(staged, 'utf8'), 'new file');
});

for (const role of ['project', 'inventory', 'mapping']) {
    test('losing the ' + role + ' lock during planning prevents publication', async t => {
        const { root, config } = await project(t);
        const path = join(root, 're-svg.config.json');
        const contents = JSON.stringify(config);
        await fs.writeFile(path, contents);
        const state = join(config.outputDir, '.re-svg/re-svg-icons');
        const mapping = join(state, 'codepoints.json');
        const lock = role === 'project' ? join(root, '.re-svg/.project.lock')
            : role === 'inventory' ? join(state, 'assets.json.lock') : mapping + '.lock';
        const read = fs.readFile;
        const mock = t.mock.method(fs, 'readFile', async (file: string, ...args: unknown[]) => {
            if (file === mapping) {
                await fs.rename(lock, lock + '.old');
                await fs.writeFile(lock, 'replacement', { flag: 'wx' });
            }
            return Reflect.apply(read, fs, [file, ...args]);
        });
        await assert.rejects(generateProject(config, { path, contents }), WriteConflict);
        mock.mock.restore();
        assert.equal(await fs.readFile(lock, 'utf8'), 'replacement');
        await assert.rejects(fs.access(mapping), { code: 'ENOENT' });
        assert.deepEqual(await fs.readdir(config.outputDir), ['.re-svg']);
    });
}

test('a redirected project state directory cannot lock another project', async t => {
    const { root } = await project(t);
    const other = await project(t);
    await fs.symlink(other.root, join(root, '.re-svg'), 'junction');
    await assert.rejects(withProjectWrite(root, async () => assert.fail()), /Expected a project state directory/);
    assert.deepEqual(await fs.readdir(other.root), ['icons']);
});

test('a config added or edited after CLI discovery prevents publication', async t => {
    const { root, config } = await project(t);
    const path = join(root, 're-svg.config.json');
    await fs.writeFile(path, '{"inputDir":"other"}');
    for (const contents of [undefined, '{}']) {
        await assert.rejects(generateProject(config, { path, contents }), /Configuration changed/);
    }
    await assert.rejects(fs.access(config.outputDir), { code: 'ENOENT' });
    assert.equal(await fs.readFile(path, 'utf8'), '{"inputDir":"other"}');
});

test('an external config edit during generation stops publication', async t => {
    const { root, config } = await project(t);
    const path = join(root, 're-svg.config.json');
    const contents = JSON.stringify(config);
    await fs.writeFile(path, contents);
    const read = fs.readFile;
    const mapping = join(config.outputDir, '.re-svg/re-svg-icons/codepoints.json');
    t.mock.method(fs, 'readFile', async (file: string, ...args: unknown[]) => {
        if (file === mapping) {
            await fs.writeFile(path, '{}');
        }
        return Reflect.apply(read, fs, [file, ...args]);
    });
    await assert.rejects(generateProject(config, { path, contents }), /Configuration changed/);
    assert.equal(await fs.readFile(path, 'utf8'), '{}');
    await assert.rejects(fs.access(mapping), { code: 'ENOENT' });
    assert.deepEqual(await fs.readdir(config.outputDir), ['.re-svg']);
});

test('failure to save the starter config rolls back outputs before releasing the project lock', async t => {
    const { root, config } = await project(t);
    const path = join(root, 're-svg.config.json');
    const starter = JSON.stringify(config);
    const open = fs.open;
    const mock = t.mock.method(fs, 'open', async (file: string, flags: string) => {
        if (file === path) {
            await assert.rejects(withProjectWrite(root, async () => assert.fail()), WriteConflict);
            throw new Error('disk full');
        }
        return open(file, flags);
    });
    await assert.rejects(generateProject(config, { path, starter }), /disk full/);
    mock.mock.restore();
    await assert.rejects(fs.access(path), { code: 'ENOENT' });
    assert.deepEqual(await fs.readdir(config.outputDir), ['.re-svg']);
    assert.deepEqual(await fs.readdir(join(config.outputDir, '.re-svg/re-svg-icons')), []);
    await generateProject(config, { path, starter });
    assert.equal(await fs.readFile(path, 'utf8'), starter);
});
