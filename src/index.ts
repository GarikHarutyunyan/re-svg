import type { AssetType, FontAssetType, OtherAssetType, RunnerOptions } from '@denysvuika/fantasticon';
import { createHash } from 'node:crypto';
import { promises as fs } from 'fs';
import { extname, isAbsolute, join, relative, sep, toNamespacedPath } from 'path';
import { assignCodepoints, readCodepoints, saveCodepoints, withCodepointLock } from './codepoints';
import { readAssetInventory, readRecordedAsset, reconcileEmptyAsset, saveAssetInventory, writeGeneratedAsset } from './generated-assets';
import { createReactFiles, isGeneratedReactData, renderReactIconData, writeReactComponent } from './react-files';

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
    reactComponentName = 'Icon'
  } = config;

  if (config.reactComponentName !== undefined && reactComponent === undefined) {
    throw new Error('reactComponentName requires a reactComponent path.');
  }

  if (!name.trim() || /[\\/\0]/.test(name)) {
    throw new Error('Font name must be a non-empty filename without path separators.');
  }

  const manifest = join(outputDir, `${name}.json`);
  const stateRoot = join(outputDir, '.re-svg');
  // Keep ordinary names readable and use a disjoint key for names that can alias a directory.
  const portableName = /^[a-z0-9_-]+(?:\.[a-z0-9_-]+)*$/i.test(name)
    && !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(name);
  const stateName = portableName ? name : `~${createHash('sha256').update(name, 'utf16le').digest('hex')}`;
  const stateDir = join(stateRoot, stateName);
  const inventoryPath = join(stateDir, 'assets.json');
  const defaultCodepointsFile = join(stateDir, 'codepoints.json');
  const codepointsFile = config.codepointsFile ?? defaultCodepointsFile;
  if (extname(codepointsFile).toLowerCase() !== '.json' || relative(codepointsFile, manifest) === '') {
    throw new Error('codepointsFile must be a separate .json file from the generated icon metadata.');
  }
  const fromStateRoot = relative(stateRoot, codepointsFile);
  if (!isAbsolute(fromStateRoot) && fromStateRoot !== '..' && !fromStateRoot.startsWith(`..${sep}`) &&
      relative(defaultCodepointsFile, codepointsFile) !== '') {
    throw new Error('Set a custom codepointsFile outside the reserved .re-svg directory.');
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
    await withCodepointLock(inventoryPath, () => withCodepointLock(codepointsFile, async () => {
      const inventory = await readAssetInventory(inventoryPath);
      const previous = await readCodepoints(codepointsFile);
      let history = previous;
      if (history === undefined) {
        if (assetTypes.includes(OtherAsset.JSON)) {
          history = await readCodepoints(manifest);
        } else {
          const recorded = await readRecordedAsset(manifest, inventory.get(OtherAsset.JSON));
          if (recorded !== undefined) history = await readCodepoints(manifest, recorded.toString('utf8'));
        }
      }
      history ??= new Map<string, number>();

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

      const originalInventory = JSON.stringify([...inventory]);
      try {
        if (discovered === undefined) {
          if (!previous) await saveCodepoints(codepointsFile, saved);
          const emptyAssets = emptyAssetContents(name);
          for (const extension of Object.values(ASSET_TYPES)) {
            await reconcileEmptyAsset(
              join(outputDir, `${name}.${extension}`), extension, emptyAssets[extension],
              requestedAssets.some(asset => asset === extension), inventory
            );
          }
          for (const extension of ['icon-data.ts', 'icon-data.js']) {
            await reconcileEmptyAsset(
              join(outputDir, `${name}.${extension}`), extension,
              renderReactIconData(name, active, extension === 'icon-data.ts'),
              reactFiles?.dataExtension === extension, inventory, content => isGeneratedReactData(content, name, extension === 'icon-data.ts')
            );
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
              await writeGeneratedAsset(join(outputDir, `${name}.${extension}`), extension, content, inventory);
            }
          }
          if (reactFiles) {
            await writeGeneratedAsset(reactFiles.dataPath, reactFiles.dataExtension, reactFiles.data, inventory);
          }
        }

        if (reactComponent !== undefined && reactFiles) {
          await writeReactComponent(reactComponent, reactFiles.component);
        }
      } finally {
        // Keep ownership of completed writes even if a later output fails.
        if (JSON.stringify([...inventory]) !== originalInventory) await saveAssetInventory(inventoryPath, inventory);
      }
    }), 'Generated assets');
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Font generation failed: ${error.message}`);
    }
    throw error;
  }
}

export default generateIconFont;
