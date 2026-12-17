import { stat } from 'node:fs/promises';
import { join } from 'node:path';

import { assignCodepoints, parseCodepoints, withCodepointLock } from './codepoints';
import { discoverIcons } from './font-generator';
import { fontPaths, nextGalleryState, parseGalleryState, warningForMissingMapping } from './font-state';
import { checkAssetDestination, digest, parseAssetInventory, readFileIfPresent, serializeInventory, statIfPresent } from './generated-assets';
import { createReactFiles, renderReactIconData } from '../react/react-files';
import { supportedFonts } from '../config/generation-config';

import type { ResolvedGenerationConfig } from '../config/generation-config';
import type { IFileChange } from '../filesystem/publish-files';

export async function withGenerationLocks<T>(config: ResolvedGenerationConfig, operation: () => Promise<T>) {
    const { inventoryPath, codepointsFile } = fontPaths(config);
    return withCodepointLock(inventoryPath, () => {
        return withCodepointLock(codepointsFile, operation);
    }, 'Generated assets');
}

export async function planGeneration(config: ResolvedGenerationConfig, existingIds?: string[]): Promise<IFileChange[]> {
    const { name, outputDir, fontTypes, assetTypes, reactComponent, reactComponentName } = config;
    const { inventoryPath, codepointsFile, galleryPath } = fontPaths(config);
    const inventoryBytes = await readFileIfPresent(inventoryPath);
    const mappingBytes = await readFileIfPresent(codepointsFile);
    const galleryBytes = await readFileIfPresent(galleryPath);
    const inventory = parseAssetInventory(inventoryPath, inventoryBytes);
    const previous = parseCodepoints(codepointsFile, mappingBytes);
    const history = previous ?? new Map<string, number>();
    const oldState = parseGalleryState(galleryPath, galleryBytes);

    const warning = previous ? undefined : warningForMissingMapping(inventory, oldState);

    if (warning) {
        console.warn(warning);
    }

    const generator = await discoverIcons(config, history.size > 0);
    const { active, saved } = assignCodepoints(generator.ids, history);
    const react = reactComponent === undefined ? undefined
        : createReactFiles(reactComponent, outputDir, name, active, reactComponentName);
    const changes: IFileChange[] = [];
    const hashes: Record<string, string> = {};

    if (!previous || saved.size !== previous.size) {
        changes.push({ path: codepointsFile, before: mappingBytes, after: JSON.stringify(Object.fromEntries(saved), null, 2) + '\n' });
    }

    const assets = generator.render ? await generator.render(active) : new Map<string, string | Buffer | undefined>();

    if (!generator.render) {
        for (const format of supportedFonts) {
            assets.set(format, undefined);
        }

        assets.set('css', '');
        for (const extension of ['icon-data.ts', 'icon-data.js']) {
            assets.set(extension, renderReactIconData(name, active, extension === 'icon-data.ts'));
        }
    } else if (react) {
        assets.set(react.dataExtension, react.data);
    }

    // Vite can resolve the .js sibling before the .ts source. Keep both owned modules in sync.
    if (react) {
        const sibling = react.dataExtension === 'icon-data.ts' ? 'icon-data.js' : 'icon-data.ts';
        const path = join(outputDir, name + '.' + sibling);
        const before = await checkAssetDestination(path, sibling, inventory);
        assets.delete(sibling);

        if (before) {
            assets.set(sibling, renderReactIconData(name, active, sibling === 'icon-data.ts'));
        }
    }

    for (const [extension, after] of assets) {
        const path = join(outputDir, name + '.' + extension);
        let before: Buffer | undefined;

        if (!generator.render) {
            const entry = await statIfPresent(path);

            if (entry && !entry.isFile()) {
                continue;
            }

            if (entry) {
                before = await readFileIfPresent(path);

                if (!before || digest(before) !== inventory.get(extension)) {
                    continue;
                }
            } else if (after === undefined || !(assetTypes.includes(extension) || react?.dataExtension === extension)) {
                continue;
            }
        } else {
            before = await checkAssetDestination(path, extension, inventory);
        }

        changes.push({ path, before, after });

        if (after === undefined) {
            inventory.delete(extension);
        } else {
            const hash = digest(after);
            inventory.set(extension, hash);

            if (fontTypes.includes(extension)) {
                hashes[extension] = hash;
            }
        }
    }

    if (reactComponent && react) {
        if (!(await statIfPresent(reactComponent))) {
            changes.push({ path: reactComponent, after: react.component });
        } else if (!(await stat(reactComponent)).isFile()) {
            throw new Error('Expected a React component file at ' + reactComponent);
        }
    }

    const baseline = existingIds && { codepoints: {}, batches: Object.fromEntries(existingIds.map(id => { return [id, 0]; })) };
    const state = nextGalleryState(oldState ?? baseline, active, history, hashes);
    changes.push({ path: galleryPath, before: galleryBytes, after: JSON.stringify(state) + '\n' });

    if (inventory.size || inventoryBytes) {
        changes.push({ path: inventoryPath, before: inventoryBytes, after: serializeInventory(inventory) });
    }

    return changes;
}
