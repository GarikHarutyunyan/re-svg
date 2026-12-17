#!/usr/bin/env node
import { program } from 'commander';

import { promises as fs } from 'fs';
import { relative } from 'path';

import { createInterface } from 'readline/promises';

import { version } from '../package.json';
import { generateIconFont } from './index';
import { generationDefaults } from './generation-config';
import { configFilename, readProjectConfig } from './project-config';

async function main() {
    program
        .name('icon-gen')
        .description('Generate icon fonts from SVG files')
        .version(version)
        .option('-i, --input <path>', 'Input directory containing SVG files')
        .option('-o, --output <path>', 'Output directory for generated fonts')
        .option('-n, --name <name>', 'Font family name')
        .option('-f, --formats <formats>', 'Comma-separated font formats (woff2, woff, ttf)')
        .option('--fonts-url <url>', 'CSS font URL path')
        .option('--react-component <path>', 'Create a .tsx or .jsx component if missing')
        .option('--react-component-name <name>', `Named React component export (default: ${generationDefaults.reactComponentName})`)
        .option('--codepoints-file <path>', 'JSON file for saved glyph mappings')
        .option('--config <path>', 'Read a JSON config from this path')
        .action(async (options) => {
        const saved = await readProjectConfig(options.config);
        let inputDir = options.input ?? saved?.inputDir;
        const firstRun = saved === undefined && !(options.input && options.output);

        if (inputDir === undefined) {
            if (saved || !process.stdin.isTTY || !process.stdout.isTTY) {
                throw new Error(`Set inputDir in ${configFilename} or pass --input <path>.`);
            }

            const defaultExists = (await fs.stat('./icons').catch(() => { return undefined; }))?.isDirectory();
            const prompt = createInterface({ input: process.stdin, output: process.stdout });
            try {
                const answer = await prompt.question(defaultExists ? 'SVG input folder [./icons]: ' : 'SVG input folder: ');
                inputDir = answer.trim() || (defaultExists ? './icons' : undefined);
            }
            finally {
                prompt.close();
            }

            if (inputDir === undefined) {
                throw new Error('An SVG input folder is required.');
            }
        }

        const configuredOutput = saved?.outputDir ?? generationDefaults.outputDir;
        const configuredName = saved?.name ?? generationDefaults.name;
        const outputDir = options.output ?? configuredOutput;
        const name = options.name ?? configuredName;

        if (saved?.reactComponent && options.reactComponent === undefined &&
            (relative(outputDir, configuredOutput) !== '' || name !== configuredName)) {
            const exists = await fs.stat(saved.reactComponent).catch((error: NodeJS.ErrnoException) => {
                if (error.code !== 'ENOENT') {
                    throw error;
                }
            });

            if (!exists) {
                throw new Error('A temporary output or font name would create the configured component with different asset imports. Run without the override to create it first, or pass --react-component with a separate path.');
            }
        }

        const config = {
            inputDir, outputDir, name,
            fontTypes: options.formats?.split(',').map((format: string) => { return format.trim(); }) ?? saved?.fontTypes,
            assetTypes: saved?.assetTypes,
            codepointsFile: options.codepointsFile ?? (name === configuredName ? saved?.codepointsFile : undefined),
            fontsUrl: options.fontsUrl ?? saved?.fontsUrl,
            reactComponent: options.reactComponent ?? saved?.reactComponent,
            reactComponentName: options.reactComponentName ?? saved?.reactComponentName
        };
        await generateIconFont(config);
        console.log(`Generated ${name} into ${outputDir}.`);

        if (firstRun && process.stdin.isTTY && process.stdout.isTTY) {
            try {
                const { reactComponent, reactComponentName, ...settings } = config;
                const starter = {
                    ...settings,
                    react: reactComponent === undefined ? undefined : {
                        componentPath: reactComponent,
                        componentName: reactComponentName
                    }
                };
                await fs.writeFile(configFilename, JSON.stringify(starter, null, 2) + '\n', { flag: 'wx' });
                console.log(`Saved ./${configFilename}`);
            }
            catch (error) {
                if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
                    throw error;
                }
            }
        }
    });
    program.command('dev')
        .description('Start a local icon gallery from the project config')
        .action(async (_options, command) => {
        const { config } = command.optsWithGlobals();
        const { startGallery } = await import('./gallery-server.js');
        const url = await startGallery(config);
        console.log(`Re Svg gallery: ${url}`);
    });
    program.command('demo')
        .description('Start a local gallery with sample icons in a temporary project')
        .action(async () => {
        const { startGalleryDemo } = await import('./gallery-demo.js');
        const { directory, url } = await startGalleryDemo();
        console.log('Re Svg gallery: ' + url);
        console.log('Demo project: ' + directory);
    });
    await program.parseAsync(process.argv);
}

main().catch((error) => {
    console.error('Error:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
