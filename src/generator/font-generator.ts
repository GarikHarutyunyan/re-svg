import { readFile } from 'node:fs/promises';
import { toNamespacedPath } from 'node:path';

import { svgProblem } from './svg-diagnostics';

import type { RunnerOptions } from '@denysvuika/fantasticon';

import type { ResolvedGenerationConfig } from '../config/generation-config';

export async function discoverIcons(config: ResolvedGenerationConfig, canBeEmpty: boolean) {
    const { generateFonts } = await import('@denysvuika/fantasticon');
    const { name, fontsUrl, fontTypes, assetTypes } = config;
    const inputDir = toNamespacedPath(config.inputDir);
    // Omit outputDir to keep discovery and rendering in memory until publication.
    const options = { inputDir, name, fontsUrl, normalize: true };
    const run = (fonts: string[], companions: string[], codepoints?: Record<string, number>) => {
        return generateFonts({ ...options, fontTypes: fonts, assetTypes: companions, codepoints } as RunnerOptions);
    };

    let ids: string[];

    try {
        const result = await run([], []);
        const failures: string[] = [];

        for (const { relativePath, absolutePath } of Object.values(result.assetsIn)) {
            let problem: string | undefined;

            try {
                problem = svgProblem(await readFile(absolutePath, 'utf8'), 'generation');
            } catch {
                problem = 'Cannot read file. Check that the file exists and is readable.';
            }

            if (problem) {
                failures.push(relativePath.split('\\').join('/') + ': ' + problem);
            }
        }

        if (failures.length) {
            throw new Error('SVG validation failed:\n' + failures.sort().join('\n'));
        }

        ids = Object.keys(result.assetsIn);
    } catch (error) {
        if (canBeEmpty && error instanceof Error && error.message === 'No SVGs found in ' + inputDir) {
            return { ids: [] };
        }

        throw error;
    }

    const render = async (codepoints: Record<string, number>) => {
        const result = await run(fontTypes, assetTypes, codepoints);
        const rendered = Object.keys(result.assetsIn);

        if (rendered.length !== ids.length || rendered.some(id => { return !Object.prototype.hasOwnProperty.call(codepoints, id); })) {
            throw new Error('SVG files changed during generation. Run the command again.');
        }

        return new Map<string, string | Buffer | undefined>(Object.entries(result.assetsOut));
    };

    return { ids, render };
}
