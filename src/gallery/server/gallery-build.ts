import { fontPaths, readGalleryState } from '../../generator/font-state';
import { readFileIfPresent } from '../../generator/generated-assets';
import { buildGallerySnapshot, type GalleryConfig } from './gallery-snapshot';

import type { IGalleryData } from '../GalleryApp/GalleryApp.types';

export type { GalleryConfig } from './gallery-snapshot';

export interface IGalleryBuild {
    props: IGalleryData;
    font?: { bytes: Buffer; mime: string };
}

export async function buildGallery(config: GalleryConfig): Promise<IGalleryBuild> {
    const paths = fontPaths(config);
    const state = await readGalleryState(paths.galleryPath) ?? { codepoints: {}, batches: {} };
    const { props, font } = await buildGallerySnapshot(config, state, readFileIfPresent);

    if (font) {
        props.fontUrl = '/api/fonts/' + font.hash + '.' + font.format;

        return { props, font: { bytes: font.bytes, mime: 'font/' + font.format } };
    }

    if (Object.keys(state.codepoints).length) {
        props.fontWarning = 'No current font is available. Select WOFF2, WOFF or TTF, run icon-gen and restart the gallery.';
    }

    return { props };
}
