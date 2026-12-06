import type { FontAssetType, OtherAssetType, RunnerOptions } from '@denysvuika/fantasticon';
import { promises as fs } from 'fs';
import { join, toNamespacedPath } from 'path';
import { createReactFiles, writeReactFiles } from './react-files';

export interface IconFontConfig {
  inputDir: string;
  outputDir: string;
  name?: string;
  fontTypes?: string[];
  assetTypes?: string[];
  fontsUrl?: string;
  reactComponent?: string;
  reactComponentName?: string;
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
    fontsUrl = './',
    reactComponent,
    reactComponentName = 'Icon'
  } = config;

  if (config.reactComponentName !== undefined && reactComponent === undefined) {
    throw new Error('reactComponentName requires a reactComponent path.');
  }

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
    const options = {
      // Match the Windows path form returned by glob when deriving glyph names.
      inputDir: toNamespacedPath(inputDir),
      name,
      fontTypes: fontTypes as FontAssetType[],
      assetTypes: assetTypes as OtherAssetType[],
      fontsUrl
    };
    if (reactComponent === undefined) {
      await generateFonts({ ...options, outputDir });
      return;
    }

    // Collect assets in memory so a name collision leaves existing output intact.
    // Fantasticon supports an omitted output directory at runtime.
    const { assetsOut, codepoints } = await generateFonts({
      ...options,
      assetTypes: [...new Set<OtherAssetType>([...options.assetTypes, 'css' as OtherAssetType])]
    } as RunnerOptions);
    const reactFiles = createReactFiles(reactComponent, outputDir, name, codepoints, reactComponentName);

    for (const [extension, content] of Object.entries(assetsOut)) {
      if (content !== undefined) {
        await fs.writeFile(join(outputDir, `${name}.${extension}`), content);
      }
    }
    await writeReactFiles(reactComponent, reactFiles);
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Font generation failed: ${error.message}`);
    }
    throw error;
  }
}

export default generateIconFont;
