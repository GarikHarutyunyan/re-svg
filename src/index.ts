import type { FontAssetType, OtherAssetType, RunnerOptions } from '@denysvuika/fantasticon';
import { promises as fs } from 'fs';
import { extname, join, relative, toNamespacedPath } from 'path';
import { assignCodepoints, readCodepoints, saveCodepoints, withCodepointLock } from './codepoints';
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
  codepointsFile?: string;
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
    reactComponentName = 'Icon',
    codepointsFile = join(outputDir, `${name}.codepoints.json`)
  } = config;

  if (config.reactComponentName !== undefined && reactComponent === undefined) {
    throw new Error('reactComponentName requires a reactComponent path.');
  }

  const manifest = join(outputDir, `${name}.json`);
  if (extname(codepointsFile).toLowerCase() !== '.json' || relative(codepointsFile, manifest) === '') {
    throw new Error('codepointsFile must be a separate .json file from the generated icon metadata.');
  }

  try {
    await fs.access(inputDir);
  } catch (error) {
    throw new Error(`Input directory does not exist: ${inputDir}`);
  }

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
      fontsUrl
    };
    await withCodepointLock(codepointsFile, async () => {
      const previous = await readCodepoints(codepointsFile);
      const history = previous ?? await readCodepoints(manifest) ?? new Map<string, number>();

      // The pinned generator can discover its canonical IDs without generating any assets.
      // It also supports an omitted output directory at runtime.
      const { assetsIn } = await generateFonts({ ...options, fontTypes: [] as FontAssetType[], assetTypes: [] as OtherAssetType[] } as RunnerOptions);
      const { active, saved } = assignCodepoints(Object.keys(assetsIn), history);
      const selectedAssets = assetTypes as OtherAssetType[];
      const result = await generateFonts({
        ...options,
        fontTypes: fontTypes as FontAssetType[],
        assetTypes: reactComponent === undefined ? selectedAssets : [...new Set([...selectedAssets, 'css' as OtherAssetType])],
        codepoints: active
      } as RunnerOptions);
      if (Object.keys(result.assetsIn).length !== Object.keys(active).length ||
          Object.keys(result.assetsIn).some(id => !Object.prototype.hasOwnProperty.call(active, id))) {
        throw new Error('SVG files changed during generation. Run the command again.');
      }

      const reactFiles = reactComponent === undefined ? undefined
        : createReactFiles(reactComponent, outputDir, name, active, reactComponentName);

      // Reserve committed glyph slots before exposing assets to consumers.
      if (!previous || saved.size !== previous.size) await saveCodepoints(codepointsFile, saved);
      for (const [extension, content] of Object.entries(result.assetsOut)) {
        if (content !== undefined) {
          await fs.writeFile(join(outputDir, `${name}.${extension}`), content);
        }
      }
      if (reactComponent !== undefined && reactFiles) await writeReactFiles(reactComponent, reactFiles);
    });
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Font generation failed: ${error.message}`);
    }
    throw error;
  }
}

export default generateIconFont;