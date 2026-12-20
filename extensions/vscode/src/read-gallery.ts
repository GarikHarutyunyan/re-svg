import { readFile, realpath } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';

import { generationDefaults, resolveGenerationConfig } from '../../../src/config/generation-config';
import { parseProjectConfig } from '../../../src/config/project-config';
import { fontPaths } from '../../../src/generator/font-state';
import { buildGallerySnapshot } from '../../../src/gallery/server/gallery-snapshot';

import type { IGalleryData } from '../../../src/gallery/GalleryApp/GalleryApp.types';

const isRecord = (value: unknown): value is Record<string, unknown> => {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
};

const isValidCodepoint = (value: unknown): value is number => {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 0x10ffff &&
        (value < 0xd800 || value > 0xdfff);
};

const isValidBatch = (value: unknown): value is number => {
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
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
        !Object.values(state.codepoints).every(isValidCodepoint) || !Object.values(state.batches).every(isValidBatch)) {
        throw new Error('Malformed gallery metadata. Regenerate with re-svg-pack@1.0.0.');
    }

    const readFont = async (path: string) => {
        try {
            return await readInside(path);
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
                throw error;
            }

            return undefined;
        }
    };
    const { props, font } = await buildGallerySnapshot({ ...resolved, gallery: config.gallery }, {
        codepoints: state.codepoints as Record<string, number>,
        batches: state.batches as Record<string, number>,
        fontHashes: isRecord(state.fontHashes) ? state.fontHashes : undefined
    }, readFont);

    if (font) {
        props.fontUrl = `data:font/${font.format};base64,${font.bytes.toString('base64')}#/${font.hash}.${font.format}`;
    } else if (Object.keys(props.state.codepoints).length) {
        throw new Error('No verified current font. Run the project CLI to regenerate, then Refresh.');
    }

    return props;
};
