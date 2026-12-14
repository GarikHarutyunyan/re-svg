import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { extname, isAbsolute, join, relative, sep } from 'node:path';

import { replaceFile } from './atomic-file';

import type { IIconFontConfig } from './index';

export function fontPaths(config: Pick<IIconFontConfig, 'outputDir' | 'name' | 'codepointsFile'>) {
    const { outputDir, name = 're-svg-icons' } = config;

    if (!name.trim() || /[\\/\0]/.test(name)) {
        throw new Error('Font name must be a non-empty filename without path separators.');
    }

    const manifest = join(outputDir, `${name}.json`);
    const stateRoot = join(outputDir, '.re-svg');
    const portableName = /^[a-z0-9_-]+(?:\.[a-z0-9_-]+)*$/i.test(name)
        && !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(name);
    const stateName = portableName ? name : `~${createHash('sha256').update(name, 'utf16le').digest('hex')}`;
    const stateDir = join(stateRoot, stateName);
    const defaultMapping = join(stateDir, 'codepoints.json');
    const codepointsFile = config.codepointsFile ?? defaultMapping;

    if (extname(codepointsFile).toLowerCase() !== '.json' || relative(codepointsFile, manifest) === '') {
        throw new Error('codepointsFile must be a separate .json file from the generated icon metadata.');
    }

    const fromRoot = relative(stateRoot, codepointsFile);

    if (!isAbsolute(fromRoot) && fromRoot !== '..' && !fromRoot.startsWith(`..${sep}`) &&
        relative(defaultMapping, codepointsFile) !== '') {
        throw new Error('Set a custom codepointsFile outside the reserved .re-svg directory.');
    }

    return { manifest, stateDir, codepointsFile, inventoryPath: join(stateDir, 'assets.json'), galleryPath: join(stateDir, 'gallery.json') };
}

export interface IGalleryState {
    codepoints: Record<string, number>;
    batches: Record<string, number>;
}

export async function readGalleryState(path: string): Promise<IGalleryState | undefined> {
    try {
        const state = JSON.parse(await readFile(path, 'utf8')) as IGalleryState;

        if (!state?.batches || !state.codepoints) {
            throw new Error('Expected saved codepoints and batches.');
        }

        return state;
    }
    catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return undefined;
        }

        throw new Error(`Cannot read gallery state at ${path}: ${(error as Error).message}`);
    }
}

export async function recordGalleryState(path: string, active: Record<string, number>, previous: ReadonlyMap<string, number>): Promise<void> {
    const old = await readGalleryState(path);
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
    const state: IGalleryState = { codepoints: active, batches: Object.fromEntries(batches) };

    if (JSON.stringify(old) !== JSON.stringify(state)) {
        await replaceFile(path, JSON.stringify(state) + '\n');
    }
}
