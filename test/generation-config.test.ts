import assert from 'node:assert/strict';
import { test } from 'node:test';

import { resolveGenerationConfig } from '../src/config/generation-config';
import { generateIconFont } from '../src/index';

const paths = { inputDir: 'icons', outputDir: 'assets' };

test('generation defaults are isolated between runs and never enable React implicitly', () => {
    const first = resolveGenerationConfig(paths);
    first.fontTypes.pop();
    first.assetTypes.push('ts');

    const second = resolveGenerationConfig(paths);
    assert.equal(second.name, 're-svg-icons');
    assert.equal(second.fontsUrl, '.');
    assert.deepEqual(second.fontTypes, ['woff2']);
    assert.deepEqual(second.assetTypes, ['css']);
    assert.equal(second.reactComponent, undefined);
    assert.equal(second.reactComponentName, undefined);
});

test('the Node API accepts paths supplied by class getters', () => {
    class Project {
        get inputDir() { return 'icons'; }

        get outputDir() { return 'assets'; }

        get codepointsFile() { return 'slots.json'; }
    }

    const resolved = resolveGenerationConfig(new Project());
    assert.equal(resolved.inputDir, 'icons');
    assert.equal(resolved.outputDir, 'assets');
    assert.equal(resolved.codepointsFile, 'slots.json');
});

test('explicit empty formats and URL prefix survive resolution without sharing caller arrays', () => {
    const config = { ...paths, name: 'custom', fontsUrl: '', fontTypes: [], assetTypes: [], codepointsFile: 'slots.json' };
    const resolved = resolveGenerationConfig(config);
    assert.equal(resolved.fontTypes.length, 0);
    assert.equal(resolved.assetTypes.length, 0);
    assert.equal(resolved.name, 'custom');
    assert.equal(resolved.fontsUrl, '');
    assert.equal(resolved.codepointsFile, 'slots.json');
    assert.notEqual(resolved.fontTypes, config.fontTypes);
    assert.notEqual(resolved.assetTypes, config.assetTypes);
});

test('React defaults to Icon and requires one CSS asset without changing the user selection', () => {
    const config = { ...paths, reactComponent: 'Icon.jsx', assetTypes: [], fontsUrl: '/static' };
    const resolved = resolveGenerationConfig(config);
    assert.equal(resolved.reactComponentName, 'Icon');
    assert.equal(resolved.fontsUrl, '/static');
    assert.deepEqual(resolved.assetTypes, ['css']);
    assert.deepEqual(config.assetTypes, []);

    const custom = resolveGenerationConfig({ ...resolved, reactComponentName: 'MyIcon' });
    assert.equal(custom.reactComponentName, 'MyIcon');
    assert.deepEqual(custom.assetTypes, ['css']);
});

test('a React name alone is rejected before generation starts', async () => {
    const config = { ...paths, reactComponentName: 'AppIcon' };
    assert.throws(() => { resolveGenerationConfig(config); }, /reactComponentName requires a reactComponent path/);
    await assert.rejects(generateIconFont(config), /reactComponentName requires a reactComponent path/);
});
