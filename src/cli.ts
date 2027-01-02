#!/usr/bin/env node
import { program } from 'commander';

import { promises as fs } from 'fs';
import { relative, resolve } from 'path';

import { createInterface } from 'readline/promises';

import { version } from '../package.json';
import { generateProject } from './generator/generation';
import { generationDefaults } from './config/generation-config';
import { configFilename, readProjectConfig } from './config/project-config';

async function main() {
    program
        .name('icon-gen')
        .allowExcessArguments(true)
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
        if (program.args.length) {
            program.error(`Unknown command '${program.args[0]}'`);
        }

        let contents: string | undefined;
        const saved = await readProjectConfig(options.config, text => { contents = text; });
        let inputDir = options.input ?? saved?.inputDir;
        const isFirstRun = saved === undefined && !(options.input && options.output);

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

        const hasTemporaryOutput = relative(outputDir, configuredOutput) !== '' || name !== configuredName;

        const config = {
            inputDir, outputDir, name,
            fontTypes: options.formats?.split(',').map((format: string) => { return format.trim(); }) ?? saved?.fontTypes,
            assetTypes: saved?.assetTypes,
            codepointsFile: options.codepointsFile ?? (name === configuredName ? saved?.codepointsFile : undefined),
            fontsUrl: options.fontsUrl ?? saved?.fontsUrl,
            reactComponent: options.reactComponent ?? saved?.reactComponent,
            reactComponentName: options.reactComponentName ?? saved?.reactComponentName
        };
        let starter: string | undefined;
        if (isFirstRun && process.stdin.isTTY && process.stdout.isTTY) {
            const { reactComponent, reactComponentName, ...settings } = config;
            starter = JSON.stringify({
                ...settings,
                react: reactComponent === undefined ? undefined : {
                    componentPath: reactComponent,
                    componentName: reactComponentName
                }
            }, null, 2) + '\n';
        }
        await generateProject(config, {
            path: resolve(options.config ?? configFilename), contents, starter,
            requiredWrapper: hasTemporaryOutput && options.reactComponent === undefined ? saved?.reactComponent : undefined
        });
        console.log(`Generated ${name} into ${outputDir}.`);
        if (starter !== undefined) {
            console.log(`Saved ./${configFilename}`);
        }
    });
    program.command('dev')
        .description('Start a local icon gallery from the project config')
        .action(async (_options, command) => {
        const { config } = command.optsWithGlobals();
        const { startGallery } = await import('./gallery/server/gallery-server.js');
        const url = await startGallery(config);
        console.log(`Re Svg gallery: ${url}`);
    });
    await program.parseAsync(process.argv);
}

main().catch((error) => {
    console.error('Error:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
