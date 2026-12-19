import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { buildGallery } from '../src/gallery/server/gallery-build';
import { readFileIfPresent } from '../src/generator/generated-assets';
import { resolveGenerationConfig } from '../src/config/generation-config';
import { generateIconFont } from '../src/index';

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>';

test('optional asset reads ignore missing files and propagate other filesystem errors', async t => {
    const directory = await mkdtemp(join(tmpdir(), 're-svg-read-'));
    t.after(() => { return rm(directory, { recursive: true, force: true }); });
    const file = join(directory, 'font.woff2');
    assert.equal(await readFileIfPresent(file), undefined);
    await writeFile(file, Buffer.from([0, 1, 255]));
    assert.deepEqual(await readFileIfPresent(file), Buffer.from([0, 1, 255]));
    await assert.rejects(readFileIfPresent(directory), { code: 'EISDIR' });
});

test('gallery uses configured fonts after switching formats and adding an icon', async t => {
    const directory = await mkdtemp(join(tmpdir(), 're-svg-gallery-formats-'));
    t.after(() => { return rm(directory, { recursive: true, force: true }); });
    const inputDir = join(directory, 'icons');
    const outputDir = join(directory, 'output');
    await mkdir(inputDir);
    await writeFile(join(inputDir, 'first.svg'), svg);
    const config = resolveGenerationConfig({ inputDir, outputDir, assetTypes: [] });
    await generateIconFont({ ...config, fontTypes: ['woff2'] });

    // Saved icon history alone cannot verify the font on disk.
    const statePath = join(outputDir, '.re-svg/re-svg-icons/gallery.json');
    const { batches, codepoints } = JSON.parse(await readFile(statePath, 'utf8'));
    // A nonzero batch distinguishes preserved history from a fresh first batch.
    batches.first = 7;
    await writeFile(statePath, JSON.stringify({ batches, codepoints }));
    const unverified = await buildGallery(config);
    assert.equal(unverified.font, undefined);
    assert.match(unverified.props.fontWarning ?? '', /run icon-gen/);

    await generateIconFont({ ...config, fontTypes: ['ttf', 'woff', 'woff2'] });
    const formats = { ...config, fontTypes: ['ttf', 'woff', 'woff2'] };
    const regenerated = await buildGallery(formats);
    assert.deepEqual(regenerated.props.state, { batches, codepoints });
    assert.equal(regenerated.font?.mime, 'font/woff2');
    const oldFont = await readFile(join(outputDir, 're-svg-icons.woff2'));
    await rm(join(outputDir, 're-svg-icons.woff2'));
    assert.equal((await buildGallery(formats)).font?.mime, 'font/woff');
    await writeFile(join(outputDir, 're-svg-icons.woff2'), oldFont);
    await writeFile(join(inputDir, 'second.svg'), svg);
    await generateIconFont({ ...config, fontTypes: ['woff'] });
    const gallery = await buildGallery({ ...config, fontTypes: ['woff'] });
    assert.deepEqual(Object.keys(gallery.props.state.codepoints).sort(), ['first', 'second']);
    assert.deepEqual(gallery.font?.bytes, await readFile(join(outputDir, 're-svg-icons.woff')));
    assert.equal(gallery.font?.mime, 'font/woff');
    assert.equal((await buildGallery({ ...config, fontTypes: [] })).font, undefined);
    const defaults = await buildGallery(config);
    assert.equal(defaults.font, undefined);
    assert.ok(defaults.props.fontWarning);
    assert.deepEqual(await readFile(join(outputDir, 're-svg-icons.woff2')), oldFont);
    await writeFile(join(outputDir, 're-svg-icons.woff'), 'replaced by the app');
    const invalid = await buildGallery({ ...config, fontTypes: ['woff'] });
    assert.equal(invalid.font, undefined);
    assert.match(invalid.props.fontWarning ?? '', /run icon-gen/);
});
