import { cpSync, existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { parseProjectConfig } from '../src/config/project-config';
import { fontPaths } from '../src/generator/font-state';
import { parseAssetInventory } from '../src/generator/generated-assets';
import { generateIconFont } from '../src/index';

export async function prepareSample(playground: string, isForced: boolean) {
    const sample = join(playground, 'sample');
    const template = join(playground, 'template');

    if (lstatSync(playground).isSymbolicLink()) {
        throw new Error('Use a local playground directory.');
    }
    if (!lstatSync(sample, { throwIfNoEntry: false })) {
        cpSync(template, sample, { recursive: true, force: false, errorOnExist: true });
    }

    if (lstatSync(sample).isSymbolicLink() ||
        readdirSync(sample, { recursive: true, withFileTypes: true }).some(entry => { return entry.isSymbolicLink(); })) {
        throw new Error('Remove symbolic links from the playground sample before generating.');
    }

    const configPath = join(sample, 're-svg.config.json');
    const config = parseProjectConfig(readFileSync(configPath, 'utf8'), configPath);
    const { inputDir, outputDir, name, reactComponent } = config;
    if (inputDir !== join(sample, 'icons') || outputDir !== join(sample, 'generated') || name !== 'preview-icons' ||
        reactComponent !== join(sample, 'Icon.tsx') || (config.reactComponentName ?? 'Icon') !== 'Icon' ||
        config.codepointsFile !== undefined) {
        throw new Error('Keep the playground paths, mapping and component names from the template.');
    }

    const { galleryPath, inventoryPath, codepointsFile } = fontPaths({ outputDir, name, codepointsFile: config.codepointsFile });
    const generated = lstatSync(galleryPath, { throwIfNoEntry: false });
    if (!isForced && generated && existsSync(inventoryPath) && existsSync(codepointsFile) && existsSync(reactComponent)) {
        const assets = parseAssetInventory(inventoryPath, readFileSync(inventoryPath));
        const inputs = [configPath, inputDir, ...readdirSync(inputDir, { recursive: true, encoding: 'utf8' }).map(file => join(inputDir, file))];
        if (inputs.every(path => lstatSync(path).mtimeMs <= generated.mtimeMs) &&
            [...assets.keys()].every(ext => existsSync(join(outputDir, name + '.' + ext)))) {
            return configPath;
        }
    }

    await generateIconFont({ ...config, inputDir, outputDir });
    return configPath;
}
