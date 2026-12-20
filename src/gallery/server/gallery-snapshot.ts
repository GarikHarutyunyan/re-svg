import { join } from 'node:path';

import { supportedFonts, type ResolvedGenerationConfig } from '../../config/generation-config';
import { digest } from '../../generator/generated-assets';
import { reactIconName } from '../../react/react-files';
import { defaultCopyMode } from '../gallery-copy';

import type { IGalleryOptions } from '../../config/project-config';
import type { IGalleryData } from '../GalleryApp/GalleryApp.types';

export type GalleryConfig = ResolvedGenerationConfig & { gallery?: IGalleryOptions };

type GallerySnapshotState = IGalleryData['state'] & { fontHashes?: Record<string, unknown> };

export const buildGallerySnapshot = async (
    config: GalleryConfig, state: GallerySnapshotState, readFont: (path: string) => Promise<Buffer | undefined>
) => {
    const { name, reactComponentName, fontTypes, outputDir } = config;
    const iconNamesById = config.reactComponent
        ? Object.fromEntries(Object.keys(state.codepoints).map(id => { return [id, reactIconName(id)]; }))
        : undefined;
    const props: IGalleryData = {
        font: name, state: { codepoints: state.codepoints, batches: state.batches }, componentName: reactComponentName, iconNamesById,
        copyMode: config.gallery?.copyOnClick ?? defaultCopyMode
    };

    for (const format of supportedFonts) {
        const expected = state.fontHashes?.[format];

        if (!fontTypes.includes(format) || typeof expected !== 'string' || !/^[a-f0-9]{64}$/.test(expected)) {
            continue;
        }

        const bytes = await readFont(join(outputDir, name + '.' + format));

        if (bytes && digest(bytes) === expected) {
            return { props, font: { bytes, format, hash: expected } };
        }
    }

    return { props };
};
