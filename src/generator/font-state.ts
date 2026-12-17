import { createHash } from 'node:crypto';
import { stat } from 'node:fs/promises';
import { extname, isAbsolute, join, relative, sep } from 'node:path';

import { parseAssetInventory, readFileIfPresent } from './generated-assets';

import type { ResolvedGenerationConfig } from '../config/generation-config';

export function fontPaths(config: Pick<ResolvedGenerationConfig, 'outputDir' | 'name' | 'codepointsFile'>) {
    const { outputDir, name } = config;

    if (!name.trim() || /[\\/\0]/.test(name)) {
        throw new Error('Font name must be a non-empty filename without path separators.');
    }

    const stateRoot = join(outputDir, '.re-svg');
    const isPortableName = /^[a-z0-9_-]+(?:\.[a-z0-9_-]+)*$/i.test(name)
        && !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(name);
    const stateName = isPortableName ? name : `~${createHash('sha256').update(name, 'utf16le').digest('hex')}`;
    const stateDir = join(stateRoot, stateName);
    const defaultMapping = join(stateDir, 'codepoints.json');
    const codepointsFile = config.codepointsFile ?? defaultMapping;

    if (extname(codepointsFile).toLowerCase() !== '.json') {
        throw new Error('codepointsFile must be a .json file.');
    }

    const fromRoot = relative(stateRoot, codepointsFile);

    if (!isAbsolute(fromRoot) && fromRoot !== '..' && !fromRoot.startsWith(`..${sep}`) &&
        relative(defaultMapping, codepointsFile) !== '') {
        throw new Error('Set a custom codepointsFile outside the reserved .re-svg directory.');
    }

    return { stateDir, codepointsFile, inventoryPath: join(stateDir, 'assets.json'), galleryPath: join(stateDir, 'gallery.json') };
}

export interface IGalleryState {
    codepoints: Record<string, number>;
    batches: Record<string, number>;
    fontHashes?: Record<string, string>;
}

export async function readGalleryState(path: string): Promise<IGalleryState | undefined> {
    return parseGalleryState(path, await readFileIfPresent(path));
}

export function parseGalleryState(path: string, bytes?: Buffer): IGalleryState | undefined {
    if (!bytes) {
        return undefined;
    }

    try {
        const state = JSON.parse(bytes.toString('utf8')) as IGalleryState;

        if (!state?.batches || !state.codepoints) {
            throw new Error('Expected saved codepoints and batches.');
        }

        return state;
    }
    catch (error) {
        throw new Error(`Cannot read gallery state at ${path}: ${(error as Error).message}`);
    }
}

const mappingWarning = 'The saved codepoint mapping is missing. Generating now may reassign existing icons. Restore the mapping or point codepointsFile to it to keep the assignments.';

export function warningForMissingMapping(inventory: ReadonlyMap<string, string>, state?: IGalleryState): string | undefined {
    if (inventory.size || state?.fontHashes || Object.keys(state?.codepoints ?? {}).length) {
        return mappingWarning;
    }

    return undefined;
}

export async function getMappingWarning(config: ResolvedGenerationConfig): Promise<string | undefined> {
    const paths = fontPaths(config);

    try {
        await stat(paths.codepointsFile);
        return undefined;
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
            throw error;
        }
    }

    const inventory = parseAssetInventory(paths.inventoryPath, await readFileIfPresent(paths.inventoryPath));
    return warningForMissingMapping(inventory, await readGalleryState(paths.galleryPath));
}

export function nextGalleryState(
    old: IGalleryState | undefined, active: Record<string, number>,
    previous: ReadonlyMap<string, number>, fontHashes: Record<string, string>
): IGalleryState {
    const batches = new Map(old ? Object.entries(old.batches) : [...previous.keys()].map(id => { return [id, 0]; }));
    let next = 0;
    for (const batch of batches.values()) {
        next = Math.max(next, batch + 1);
    }
    for (const id of Object.keys(active)) {
        if (!batches.has(id)) {
            batches.set(id, next);
        }
    }
    return { codepoints: active, batches: Object.fromEntries(batches), fontHashes };
}
