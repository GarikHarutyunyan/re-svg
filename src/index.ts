import type { FontAssetType, OtherAssetType } from '@denysvuika/fantasticon';
import { promises as fs } from 'fs';
import { toNamespacedPath } from 'path';

export interface IconFontConfig {
  inputDir: string;
  outputDir: string;
  name?: string;
  fontTypes?: string[];
  assetTypes?: string[];
  fontsUrl?: string;
}

/**
 * Generate icon fonts from SVG files
 * @param config Configuration for icon font generation
 * @throws Error if inputDir doesn't exist or SVG files cannot be processed
 */
export async function generateIconFont(config: IconFontConfig): Promise<void> {
  const {
    inputDir,
    outputDir,
    name = 're-svg-icons',
    fontTypes = ['woff2', 'woff', 'ttf', 'eot'],
    assetTypes = ['css', 'json', 'html'],
    fontsUrl = './'
  } = config;

  // Validate input directory exists
  try {
    await fs.access(inputDir);
  } catch (error) {
    throw new Error(`Input directory does not exist: ${inputDir}`);
  }

  // Create output directory if it doesn't exist
  try {
    await fs.mkdir(outputDir, { recursive: true });
  } catch (error) {
    throw new Error(`Cannot create output directory: ${outputDir}`);
  }

  try {
    const { generateFonts } = await import('@denysvuika/fantasticon');
    await generateFonts({
      // Match the Windows path form returned by glob when deriving glyph names.
      inputDir: toNamespacedPath(inputDir),
      outputDir,
      name,
      fontTypes: fontTypes as FontAssetType[],
      assetTypes: assetTypes as OtherAssetType[],
      fontsUrl
    });
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Font generation failed: ${error.message}`);
    }
    throw error;
  }
}

export default generateIconFont;
