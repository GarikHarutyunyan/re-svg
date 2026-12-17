import { promises as fs } from 'node:fs';

import { resolveGenerationConfig } from './config/generation-config';
import { planGeneration, withGenerationLocks } from './generator/generation';
import { publishFiles } from './filesystem/publish-files';

export interface IIconFontConfig {
    inputDir: string;
    outputDir: string;
    name?: string;
    fontTypes?: string[];
    assetTypes?: string[];
    fontsUrl?: string;
    reactComponent?: string;
    reactComponentName?: string;
    codepointsFile?: string;
}

/**
 * Generate icon fonts from SVG files
 * @param config Configuration for icon font generation
 * @throws Error if inputDir doesn't exist or SVG files cannot be processed
 */
export async function generateIconFont(config: IIconFontConfig): Promise<void> {
    const resolved = resolveGenerationConfig(config);
    const { inputDir, outputDir } = resolved;

    try {
        await fs.access(inputDir);
    }
    catch (error) {
        throw new Error(`Input directory does not exist: ${inputDir}`);
    }
    try {
        await fs.mkdir(outputDir, { recursive: true });
    }
    catch (error) {
        throw new Error(`Cannot create output directory: ${outputDir}`);
    }
    try {
        await withGenerationLocks(resolved, async () => {
            await publishFiles(await planGeneration(resolved), async () => {});
        });
    }
    catch (error) {
        if (error instanceof Error) {
            throw new Error(`Font generation failed: ${error.message}`);
        }

        throw error;
    }
}

export default generateIconFont;
