import { FontAssetType, generateFonts, OtherAssetType } from 'fantasticon';
import { promises as fs } from 'fs';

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
    fontTypes = [FontAssetType.WOFF2, FontAssetType.WOFF, FontAssetType.TTF, FontAssetType.EOT],
    assetTypes = [OtherAssetType.CSS, OtherAssetType.JSON, OtherAssetType.HTML],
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
    // Fantasticon 2 passes Windows path separators to glob as escapes.
    const generate = process.platform === 'win32'
      ? (await import('@fukumong/fantasticon')).generateFonts
      : generateFonts;

    await generate({
      inputDir,
      outputDir,
      name,
      fontTypes: fontTypes as any,
      assetTypes: assetTypes as any,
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
