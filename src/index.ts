import type { AssetType, FontAssetType, OtherAssetType, RunnerOptions } from '@denysvuika/fantasticon';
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

function emptyAssetContents(name: string): Partial<Record<AssetType, string>> {
  // Match the pinned generator's default names so existing imports still resolve.
  const enumName = name.replace(/[^a-zA-Z0-9]+(.)?/g, (_, next: string | undefined) => next?.toUpperCase() ?? '')
    .replace(/^./, first => first.toUpperCase());
  const constantName = name.replace(/([a-z])([A-Z])/g, '$1_$2').replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '').toUpperCase();
  const sassVariables = `$${name}-font: ${JSON.stringify(name)}`;
  return {
    css: '',
    json: '{}\n',
    ts: [
      `export type ${enumName}Id = never;`,
      `export type ${enumName}Key = never;`,
      `export enum ${enumName} {}`,
      `export const ${constantName}_CODEPOINTS: { [key in ${enumName}]: string } = {};`,
      ''
    ].join('\n'),
    scss: `${sassVariables};\n$${name}-map: ();\n`,
    sass: `${sassVariables}\n$${name}-map: ()\n`
  };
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
    const { generateFonts, ASSET_TYPES, OtherAssetType: OtherAsset } = await import('@denysvuika/fantasticon');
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
      const discovered = await generateFonts({ ...options, fontTypes: [] as FontAssetType[], assetTypes: [] as OtherAssetType[] } as RunnerOptions)
        .catch((error: unknown) => {
          // Fantasticon rejects empty input. Allow it after a successful generation.
          if (history.size > 0 && error instanceof Error && error.message === `No SVGs found in ${options.inputDir}`) {
            return undefined;
          }
          throw error;
        });
      const { active, saved } = assignCodepoints(Object.keys(discovered?.assetsIn ?? {}), history);
      const selectedAssets = assetTypes as OtherAssetType[];
      const requestedAssets = reactComponent === undefined
        ? selectedAssets
        : [...new Set([...selectedAssets, OtherAsset.CSS])];
      const reactFiles = reactComponent === undefined ? undefined
        : createReactFiles(reactComponent, outputDir, name, active, reactComponentName);

      if (discovered === undefined) {
        // Preserve assets that consumers import even when there are no active icons.
        if (!previous) await saveCodepoints(codepointsFile, saved);
        const existingAssets = new Set((await fs.readdir(outputDir, { withFileTypes: true }))
          .filter(entry => entry.isFile())
          .map(entry => entry.name));
        const emptyAssets = emptyAssetContents(name);
        for (const extension of Object.values(ASSET_TYPES)) {
          const filename = `${name}.${extension}`;
          const path = join(outputDir, filename);
          const content = emptyAssets[extension];
          if (content === undefined) {
            if (existingAssets.has(filename)) await fs.rm(path, { force: true });
          } else if (existingAssets.has(filename) || requestedAssets.some(asset => asset === extension)) {
            await fs.writeFile(path, content);
          }
        }
      } else {
        const result = await generateFonts({
          ...options,
          fontTypes: fontTypes as FontAssetType[],
          assetTypes: requestedAssets,
          codepoints: active
        } as RunnerOptions);
        if (Object.keys(result.assetsIn).length !== Object.keys(active).length ||
            Object.keys(result.assetsIn).some(id => !Object.prototype.hasOwnProperty.call(active, id))) {
          throw new Error('SVG files changed during generation. Run the command again.');
        }

        // Reserve committed glyph slots before exposing assets to consumers.
        if (!previous || saved.size !== previous.size) await saveCodepoints(codepointsFile, saved);
        for (const [extension, content] of Object.entries(result.assetsOut)) {
          if (content !== undefined) {
            await fs.writeFile(join(outputDir, `${name}.${extension}`), content);
          }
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