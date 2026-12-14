import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

test('build cleanup removes obsolete compiled files and preserves source files', async t => {
    const directory = await mkdtemp(join(tmpdir(), 're-svg-build-clean-'));
    t.after(() => { return rm(directory, { recursive: true, force: true }); });
    const packageFile = resolve(__dirname, '../../../package.json');
    const { scripts } = JSON.parse(await readFile(packageFile, 'utf8'));
    await mkdir(join(directory, 'lib/gallery'), { recursive: true });
    await mkdir(join(directory, 'src'));
    await writeFile(join(directory, 'lib/gallery/DirectoryPicker.js'), 'obsolete');
    await writeFile(join(directory, 'src/keep.ts'), 'source');
    // Run the real cleanup command in an isolated project, including a second run on missing output.
    for (let attempt = 0; attempt < 2; attempt++) {
        const result = spawnSync(scripts.clean, { cwd: directory, encoding: 'utf8', shell: true });
        assert.equal(result.status, 0, result.stderr);
        assert.deepEqual(await readdir(directory), ['src']);
        assert.equal(await readFile(join(directory, 'src/keep.ts'), 'utf8'), 'source');
    }
});
