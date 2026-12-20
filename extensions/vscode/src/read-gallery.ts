import { createHash } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

import { generationDefaults, resolveGenerationConfig, supportedFonts } from '../../../src/config/generation-config';
import { parseProjectConfig } from '../../../src/config/project-config';
import { fontPaths } from '../../../src/generator/font-state';
import { defaultCopyMode } from '../../../src/gallery/gallery-copy';
import { reactIconName } from '../../../src/react/react-files';

import type { IGalleryData } from '../../../src/gallery/GalleryApp/GalleryApp.types';

const isRecord = (value: unknown): value is Record<string, unknown> => {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
};

/** Desktop prototype: read verified bytes, never execute the selected project's code. */
export const readLocalGallery = async (workspaceRoot: string, configPath: string): Promise<IGalleryData> => {
    const root = await realpath(workspaceRoot);
    const readInside = async (path: string) => {
        const canonical = await realpath(path);
        const fromRoot = relative(root, canonical);

        if (isAbsolute(fromRoot) || fromRoot === '..' || fromRoot.startsWith('..' + sep)) {
            throw new Error('Gallery resources must stay inside the selected workspace, including symlinks.');
        }

        return readFile(canonical);
    };

    const config = parseProjectConfig((await readInside(configPath)).toString('utf8'), configPath);
    const outputDir = config.outputDir ?? resolve(dirname(configPath), generationDefaults.outputDir);
    const resolved = resolveGenerationConfig({ ...config, inputDir: config.inputDir ?? dirname(configPath), outputDir });
    const state: unknown = JSON.parse((await readInside(fontPaths(resolved).galleryPath)).toString('utf8'));

    if (!isRecord(state) || !isRecord(state.codepoints) || !isRecord(state.batches) ||
        Object.values(state.codepoints).some(value => { return !Number.isInteger(value) || (value as number) < 0 || (value as number) > 0x10ffff || ((value as number) >= 0xd800 && (value as number) <= 0xdfff); }) ||
        Object.values(state.batches).some(value => { return !Number.isSafeInteger(value) || (value as number) < 0; })) {
        throw new Error('Malformed gallery metadata. Regenerate with re-svg-pack@1.0.0.');
    }

    const codepoints = state.codepoints as Record<string, number>;
    const data: IGalleryData = {
        font: resolved.name, state: { codepoints, batches: state.batches as Record<string, number> },
        componentName: resolved.reactComponentName, copyMode: config.gallery?.copyOnClick ?? defaultCopyMode,
        iconNames: config.reactComponent ? Object.fromEntries(Object.keys(codepoints).map(id => { return [reactIconName(id), id]; })) : undefined
    };

    for (const format of supportedFonts) {
        const expected = isRecord(state.fontHashes) ? state.fontHashes[format] : undefined;

        if (!resolved.fontTypes.includes(format) || typeof expected !== 'string' || !/^[a-f0-9]{64}$/.test(expected)) {
            continue;
        }

        let bytes: Buffer;

        try {
            bytes = await readInside(join(outputDir, resolved.name + '.' + format));
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
                continue;
            }

            throw error;
        }

        if (createHash('sha256').update(bytes).digest('hex') === expected) {
            // Serve the verified snapshot, not a file that could change after verification.
            data.fontUrl = `data:font/${format};base64,${bytes.toString('base64')}#/${expected}.${format}`;

            return data;
        }
    }

    if (Object.keys(codepoints).length) {
        throw new Error('No verified current font. Run the project CLI to regenerate, then Refresh.');
    }

    return data;
};
