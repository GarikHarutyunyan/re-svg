import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { startGallery } from './gallery-server';
import { generateIconFont } from './index';
import { configFilename } from './project-config';

const samples = {
    'arrow-left.svg': "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\">\n  <path d=\"M11 3 2 12l9 9v-6h11V9H11z\"/>\n</svg>\n",
    'check.svg': "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\">\n  <path d=\"m2 12 4-4 4 4 8-8 4 4-12 12z\"/>\n</svg>\n",
    'plus.svg': "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\">\n  <path d=\"M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z\"/>\n</svg>\n"
};

export const startGalleryDemo = async () => {
    const directory = await mkdtemp(join(tmpdir(), 're-svg-demo-'));
    const config = {
        inputDir: 'icons',
        outputDir: 'generated',
        name: 'demo-icons',
        fontTypes: ['woff2'],
        assetTypes: ['css', 'json'],
        react: { componentPath: 'Icon.tsx' },
        gallery: { copyOnClick: 'component' }
    };
    const configPath = join(directory, configFilename);
    const inputDir = join(directory, config.inputDir);
    try {
        await mkdir(inputDir);
        await Promise.all(Object.entries(samples).map(([filename, svg]) => { return writeFile(join(inputDir, filename), svg); }));
        await writeFile(configPath, JSON.stringify(config, null, 2) + '\n');
        await generateIconFont({
            ...config,
            inputDir,
            outputDir: join(directory, config.outputDir),
            reactComponent: join(directory, config.react.componentPath)
        });
        const url = await startGallery(configPath);
        return { directory, url };
    }
    catch (error) {
        await rm(directory, { recursive: true, force: true });
        throw error;
    }
};
