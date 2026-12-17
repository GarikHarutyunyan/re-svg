import { join } from 'node:path';

import { reactIconName } from '../../react/react-files';
import { fontPaths, readGalleryState } from '../../generator/font-state';
import { digest, readFileIfPresent } from '../../generator/generated-assets';
import { defaultCopyMode } from '../gallery-copy';
import { supportedFonts, type ResolvedGenerationConfig } from '../../config/generation-config';

import type { IGalleryData } from '../GalleryApp/GalleryApp.types';
import type { IGalleryOptions } from '../../config/project-config';

export type GalleryConfig = ResolvedGenerationConfig & { gallery?: IGalleryOptions };

export interface IGalleryBuild {
    props: IGalleryData;
    font?: { bytes: Buffer; mime: string };
}

export async function buildGallery(config: GalleryConfig): Promise<IGalleryBuild> {
    const paths = fontPaths(config);
    const { name, reactComponentName, fontTypes, outputDir } = config;
    const state = await readGalleryState(paths.galleryPath) ?? { codepoints: {}, batches: {}, fontHashes: {} };
    const iconNames = config.reactComponent
        ? Object.fromEntries(Object.keys(state.codepoints).map(id => { return [reactIconName(id), id]; }))
        : undefined;
    const props: IGalleryData = {
        font: name, state: { codepoints: state.codepoints, batches: state.batches }, componentName: reactComponentName, iconNames,
        copyMode: config.gallery?.copyOnClick ?? defaultCopyMode
    };

    for (const format of supportedFonts) {
        const expected = state.fontHashes?.[format];

        if (!expected || !fontTypes.includes(format)) {
            continue;
        }

        const bytes = await readFileIfPresent(join(outputDir, name + '.' + format));

        if (bytes && digest(bytes) === expected) {
            props.fontUrl = '/api/fonts/' + expected + '.' + format;
            return { props, font: { bytes, mime: 'font/' + format } };
        }
    }

    if (Object.keys(state.codepoints).length) {
        props.fontWarning = 'No current font is available. Select WOFF2, WOFF or TTF, run icon-gen and restart the gallery.';
    }

    return { props };
}
