import { generateProject } from './generator/generation';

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
    await generateProject(config);
}

export default generateIconFont;
