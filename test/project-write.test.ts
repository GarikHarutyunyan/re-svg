import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import { withProjectWrite, WriteConflict } from '../src/filesystem/project-write';
import { generateProject } from '../src/generator/generation';
import { generateIconFont } from '../src/index';

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';

async function project(t: TestContext) {
    const root = await fs.mkdtemp(join(tmpdir(), 're-svg-write-'));
    t.after(() => fs.rm(root, { recursive: true, force: true, maxRetries: 5 }));
    const inputDir = join(root, 'icons');
    await fs.mkdir(inputDir);
    await fs.writeFile(join(inputDir, 'base.svg'), svg);
    return { root, config: { inputDir, outputDir: join(root, 'out') } };
}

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
