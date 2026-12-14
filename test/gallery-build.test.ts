import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { buildGallery } from '../src/gallery-build';
import { generateIconFont } from '../src/index';

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>';

test('gallery uses configured fonts after switching formats and adding an icon', async t => {
    const directory = await mkdtemp(join(tmpdir(), 're-svg-gallery-formats-'));
    t.after(() => { return rm(directory, { recursive: true, force: true }); });
    const inputDir = join(directory, 'icons');
    const outputDir = join(directory, 'output');
    await mkdir(inputDir);
    await writeFile(join(inputDir, 'first.svg'), svg);
    const config = { inputDir, outputDir, assetTypes: ['json'] };
    await generateIconFont({ ...config, fontTypes: ['woff2'] });
    const oldFont = await readFile(join(outputDir, 're-svg-icons.woff2'));
    await writeFile(join(inputDir, 'second.svg'), svg);
    await generateIconFont({ ...config, fontTypes: ['woff'] });
    const gallery = await buildGallery({ ...config, fontTypes: ['woff'] });
    assert.deepEqual(Object.keys(gallery.props.state.codepoints).sort(), ['first', 'second']);
    assert.ok(gallery.fontCss.includes((await readFile(join(outputDir, 're-svg-icons.woff'))).toString('base64')));
    assert.ok(!gallery.fontCss.includes(oldFont.toString('base64')));
    assert.equal((await buildGallery({ ...config, fontTypes: [] })).fontCss, '');
    const defaults = await buildGallery(config);
    assert.ok(defaults.fontCss.includes(oldFont.toString('base64')));
});


test('generation and gallery imports reject SVG output inside the source folder without overwriting sources', async t => {
    const directory = await mkdtemp(join(tmpdir(), 're-svg-source-safety-'));
    t.after(() => { return rm(directory, { recursive: true, force: true }); });
    await writeFile(join(directory, 'icons.svg'), svg);
    const config = { inputDir: directory, outputDir: directory, name: 'icons', fontTypes: ['svg'], assetTypes: [] };
    await assert.rejects(generateIconFont(config), /outside the SVG input/);
    const { importUploads } = await import('../src/gallery-import.js');
    await assert.rejects(importUploads(config, [{ name: 'added', original: 'added.svg', svg }], async () => {}), /outside the SVG input/);
    assert.equal(await readFile(join(directory, 'icons.svg'), 'utf8'), svg);
    await assert.rejects(readFile(join(directory, 'added.svg')), { code: 'ENOENT' });
    await generateIconFont({ ...config, fontTypes: ['woff'] });
});
