import { assertSvgOutputSafe } from './svg-output';
import type { AssetType, FontAssetType, OtherAssetType, RunnerOptions } from '@denysvuika/fantasticon';

import { promises as fs } from 'fs';
import { join, toNamespacedPath } from 'path';

import { fontPaths, recordGalleryState } from './font-state';
import { assignCodepoints, readCodepoints, saveCodepoints, withCodepointLock } from './codepoints';
import { readAssetInventory, readRecordedAsset, reconcileEmptyAsset, saveAssetInventory, writeGeneratedAsset } from './generated-assets';
import { createReactFiles, isGeneratedReactData, renderReactIconData, writeReactComponent } from './react-files';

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

function emptyAssetContents(name: string): Partial<Record<AssetType, string>> {
    // Match the pinned generator's default names so existing imports still resolve.
    const enumName = name.replace(/[^a-zA-Z0-9]+(.)?/g, (_, next: string | undefined) => { return next?.toUpperCase() ?? ''; })
        .replace(/^./, first => { return first.toUpperCase(); });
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

export async function generateIconFont(config: IIconFontConfig): Promise<void> {
    const { inputDir, outputDir, name = 're-svg-icons', fontTypes = ['woff2', 'woff', 'ttf', 'eot'], assetTypes = ['css', 'json', 'html'], fontsUrl = './', reactComponent, reactComponentName = 'Icon' } = config;

    if (config.reactComponentName !== undefined && reactComponent === undefined) {
        throw new Error('reactComponentName requires a reactComponent path.');
    }

    await assertSvgOutputSafe(inputDir, outputDir, fontTypes);

    const { manifest, inventoryPath, codepointsFile, galleryPath } = fontPaths(config);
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
        const { generateFonts, ASSET_TYPES, OtherAssetType: OtherAsset } = await import('@denysvuika/fantasticon');
        const options = {
            // Match the Windows path form returned by glob when deriving glyph names.
            inputDir: toNamespacedPath(inputDir),
            name,
            fontsUrl
        };
        await withCodepointLock(inventoryPath, () => {
            return withCodepointLock(codepointsFile, async () => {
                const inventory = await readAssetInventory(inventoryPath);
                const previous = await readCodepoints(codepointsFile);
                let history = previous;

                if (history === undefined) {
                    if (assetTypes.includes(OtherAsset.JSON)) {
                        history = await readCodepoints(manifest);
                    }
                    else {
                        const recorded = await readRecordedAsset(manifest, inventory.get(OtherAsset.JSON));

                        if (recorded !== undefined) {
                            history = await readCodepoints(manifest, recorded.toString('utf8'));
                        }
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
                        if (!previous) {
                            await saveCodepoints(codepointsFile, saved);
                        }

                        const emptyAssets = emptyAssetContents(name);
                        for (const extension of Object.values(ASSET_TYPES)) {
                            await reconcileEmptyAsset(join(outputDir, `${name}.${extension}`), extension, emptyAssets[extension], requestedAssets.some(asset => { return asset === extension; }), inventory);
                        }
                        for (const extension of ['icon-data.ts', 'icon-data.js']) {
                            await reconcileEmptyAsset(join(outputDir, `${name}.${extension}`), extension, renderReactIconData(name, active, extension === 'icon-data.ts'), reactFiles?.dataExtension === extension, inventory, content => { return isGeneratedReactData(content, name, extension === 'icon-data.ts'); });
                        }
                    }
                    else {
                        const result = await generateFonts({
                            ...options,
                            fontTypes: fontTypes as FontAssetType[],
                            assetTypes: requestedAssets,
                            // Keep existing glyphs at the same scale when SVGs use different viewBox sizes.
                            normalize: true,
                            codepoints: active
                        } as RunnerOptions);

                        if (Object.keys(result.assetsIn).length !== Object.keys(active).length ||
                            Object.keys(result.assetsIn).some(id => { return !Object.prototype.hasOwnProperty.call(active, id); })) {
                            throw new Error('SVG files changed during generation. Run the command again.');
                        }
                        // Reserve committed glyph slots before exposing assets to consumers.

                        if (!previous || saved.size !== previous.size) {
                            await saveCodepoints(codepointsFile, saved);
                        }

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

                    await recordGalleryState(galleryPath, active, history);
                }
                finally {
                    // Keep ownership of completed writes even if a later output fails.
                    if (JSON.stringify([...inventory]) !== originalInventory) {
                        await saveAssetInventory(inventoryPath, inventory);
                    }
                }
            });
        }, 'Generated assets');
    }
    catch (error) {
        if (error instanceof Error) {
            throw new Error(`Font generation failed: ${error.message}`);
        }

        throw error;
    }
}

export default generateIconFont;
/** @deprecated Use IIconFontConfig. */
export type IconFontConfig = IIconFontConfig;
