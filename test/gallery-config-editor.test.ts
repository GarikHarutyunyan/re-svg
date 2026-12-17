import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseEditorConfig } from '../src/gallery/ConfigEditor/ConfigEditor.config';

test('editor rejects invalid groups and unsupported formats instead of silently dropping them', () => {
    for (const contents of ['null', '[]', 'true', '{', '{"react":null}', '{"gallery":[]}', '{"fontTypes":"woff"}',
        '{"fontTypes":["eot"]}', '{"assetTypes":["json"]}', '{"assetTypes":null}']) {
        assert.throws(() => { parseEditorConfig(contents); });
    }
});

test('editor preserves omitted and empty selections, relative paths and empty URL prefixes', () => {
    for (const formats of [{}, { fontTypes: [], assetTypes: [] }, { fontTypes: ['woff', 'woff2'], assetTypes: ['css'] }]) {
        const config = {
            inputDir: '../icons', fontsUrl: '', ...formats,
            react: { componentPath: './Icon/index.tsx' }, gallery: { copyOnClick: 'component' }
        };
        assert.deepEqual(parseEditorConfig('\uFEFF' + JSON.stringify(config)), config);
    }
});
