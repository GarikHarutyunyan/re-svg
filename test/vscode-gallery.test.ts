import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { readLocalGallery } from '../extensions/vscode/src/read-gallery';
import { resolveGenerationConfig } from '../src/config/generation-config';
import { fontPaths } from '../src/generator/font-state';
import { generateIconFont } from '../src/index';
import { buildGallery } from '../src/gallery/server/gallery-build';
import { galleryCopyText } from '../src/gallery/gallery-copy';
import { filterIconIds } from '../src/gallery/ReadOnlyGallery/filter-icon-ids';

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>';

test('ID search preserves order, trims whitespace and restores all icons', () => {
    const ids = ['arrow-left', 'Check', 'arrow-right'];
    assert.deepEqual(filterIconIds(ids, ' ARROW '), ['arrow-left', 'arrow-right']);
    assert.deepEqual(filterIconIds(ids, 'check'), ['Check']);
    assert.deepEqual(filterIconIds(ids, '   '), ids);
    assert.deepEqual(filterIconIds(ids, 'missing'), []);
    assert.deepEqual(filterIconIds([], 'a'), []);
    const recent = Array.from({ length: 40 }, (_, index) => { return 'icon-' + index; });
    assert.deepEqual(filterIconIds(ids, '', true), ids);
    assert.deepEqual(filterIconIds(recent, ' ', true), recent.slice(0, 35));
    assert.deepEqual(filterIconIds(recent, 'ICON-39', true), ['icon-39']);
    assert.deepEqual(filterIconIds(recent, 'icon', true), recent);
    assert.deepEqual(filterIconIds(recent, ''), recent);
});

for (const extension of ['jsx', 'tsx']) {
    test(`desktop reader matches the browser for real generated ${extension} assets`, async t => {
        const root = await mkdtemp(join(tmpdir(), 're-svg-vscode-'));
        t.after(() => { return rm(root, { recursive: true, force: true }); });
        const inputDir = join(root, 'source icons');
        const outputDir = join(root, 'custom output');
        const configPath = join(root, 're-svg.config.json');
        await mkdir(inputDir);
        await writeFile(join(inputDir, 'arrow-left.svg'), svg);
        const config = resolveGenerationConfig({
            inputDir, outputDir, name: 'custom.font', fontTypes: ['woff2', 'woff'],
            reactComponent: join(root, 'Icon.' + extension), reactComponentName: 'AppIcon'
        });
        await writeFile(configPath, JSON.stringify({ inputDir: './source icons', outputDir: './custom output', name: config.name,
            fontTypes: config.fontTypes, react: { componentPath: './Icon.' + extension, componentName: 'AppIcon' }, gallery: { copyOnClick: 'component' } }));
        await generateIconFont(config);
        const statePath = fontPaths(config).galleryPath;
        const originalState = await readFile(statePath);
        const wrapperPath = join(root, 'Icon.' + extension);
        const wrapper = await readFile(wrapperPath);
        const data = await readLocalGallery(root, configPath);
        const browser = await buildGallery({ ...config, gallery: { copyOnClick: 'component' } });
        const { fontUrl: _browserUrl, ...browserProps } = browser.props;
        const { fontUrl, ...props } = data;
        assert.deepEqual(props, browserProps);
        assert.match(fontUrl!, /^data:font\/woff2;base64,/);
        const encoded = fontUrl!.split(';base64,')[1].split('#')[0];
        assert.deepEqual(Buffer.from(encoded, 'base64'), browser.font!.bytes);
        assert.equal(galleryCopyText('arrow-left', data.copyMode, data.iconNamesById, data.componentName), '<AppIcon iconName={IconName.ArrowLeft} />');
        assert.deepEqual(await readFile(wrapperPath), wrapper);
        assert.deepEqual(await readFile(statePath), originalState);

        // Failed preferred font falls back to another configured verified format.
        await writeFile(join(outputDir, 'custom.font.woff2'), 'stale');
        assert.match((await readLocalGallery(root, configPath)).fontUrl!, /^data:font\/woff;base64,/);
        await rm(join(outputDir, 'custom.font.woff'));
        await assert.rejects(readLocalGallery(root, configPath), /No verified current font/);

        for (const state of [null, [], { codepoints: [], batches: {} }, { codepoints: { a: -1 }, batches: {} },
            { codepoints: { a: 0xd800 }, batches: {} }, { codepoints: { a: 0x110000 }, batches: {} },
            { codepoints: { a: 1.5 }, batches: {} }, { codepoints: {}, batches: { a: -1 } },
            { codepoints: {}, batches: { a: Number.MAX_SAFE_INTEGER + 1 } }, { codepoints: { a: 1 }, batches: { a: 'x' } }]) {
            await writeFile(statePath, JSON.stringify(state));
            await assert.rejects(readLocalGallery(root, configPath), /Malformed gallery/);
        }

        await writeFile(statePath, JSON.stringify({ codepoints: {}, batches: {} }));
        assert.equal((await readLocalGallery(root, configPath)).fontUrl, undefined);
        await writeFile(statePath, JSON.stringify({ codepoints: { a: 1 }, batches: {} }));
        await assert.rejects(readLocalGallery(root, configPath), /No verified current font/);
        await writeFile(statePath, 'not json');
        await assert.rejects(readLocalGallery(root, configPath), SyntaxError);
        await rm(statePath);
        await assert.rejects(readLocalGallery(root, configPath), { code: 'ENOENT' });
    });
}

test('reader rejects cross-project paths and junctions before reading metadata', async t => {
    const base = await mkdtemp(join(tmpdir(), 're-svg-boundary-'));
    t.after(() => { return rm(base, { recursive: true, force: true }); });
    const root = join(base, 'app');
    const outside = join(base, 'other');
    await mkdir(root);
    await mkdir(join(outside, '.re-svg/re-svg-icons'), { recursive: true });
    await writeFile(join(outside, '.re-svg/re-svg-icons/gallery.json'), '{"codepoints":{},"batches":{}}');
    const configPath = join(root, 're-svg.config.json');
    await writeFile(configPath, JSON.stringify({ outputDir: '../other' }));
    await assert.rejects(readLocalGallery(root, configPath), /inside the selected workspace/);
    await symlink(outside, join(root, 'linked'), 'junction');
    await writeFile(configPath, JSON.stringify({ outputDir: './linked' }));
    await assert.rejects(readLocalGallery(root, configPath), /including symlinks/);
    const foreignConfig = join(outside, 're-svg.config.json');
    await writeFile(foreignConfig, '{}');
    await assert.rejects(readLocalGallery(root, foreignConfig), /inside the selected workspace/);
});
