import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseEditorConfig, setFormatMode, editorFormatMode } from '../src/gallery/ConfigEditor/ConfigEditor.config';

test('config editor rejects non-object documents and invalid nested groups before updating the form', () => {
    for (const contents of ['null', '[]', 'true', '42', '"text"', '{', '{"react":null}', '{"gallery":[]}']) {
        assert.throws(() => { parseEditorConfig(contents); });
    }
    assert.deepEqual(parseEditorConfig('\uFEFF{"inputDir":"./icons","react":{},"gallery":{}}'), {
        inputDir: './icons', react: {}, gallery: {}
    });
});

test('config editor keeps defaults, explicit empty selections and custom formats distinct', () => {
    for (const field of ['fontTypes', 'assetTypes'] as const) {
        const initial = JSON.stringify({ inputDir: './icons', [field]: ['woff2'] });
        const none = setFormatMode(initial, field, 'none');
        assert.deepEqual(parseEditorConfig(none)[field], []);
        assert.equal(parseEditorConfig(none).inputDir, './icons');
        const defaults = setFormatMode(none, field, 'default');
        assert.equal(Object.prototype.hasOwnProperty.call(parseEditorConfig(defaults), field), false);
        assert.ok((parseEditorConfig(setFormatMode(defaults, field, 'custom'))[field] as string[]).length);
        assert.throws(() => { setFormatMode(initial, field, 'invalid'); });
    }
});


test('custom format editing remains visible after clearing its value', () => {
    assert.equal(editorFormatMode([], 'custom'), 'custom');
    assert.equal(editorFormatMode([], 'none'), 'none');
    assert.equal(editorFormatMode([]), 'none');
    assert.equal(editorFormatMode(undefined), 'default');
    assert.equal(editorFormatMode(['woff']), 'custom');
});
