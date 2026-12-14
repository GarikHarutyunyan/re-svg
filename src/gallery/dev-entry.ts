import { mountGallery } from '../gallery-client';
import { browserGalleryHost } from './browser-host';

import type { IGalleryData } from './GalleryApp/GalleryApp.types';
import type { IGalleryHost } from './gallery-host';

const host: IGalleryHost = {
    ...browserGalleryHost,
    refreshGallery: async () => { window.location.reload(); }
};

const start = async () => {
    const response = await fetch('/api/gallery');

    if (!response.ok) {
        throw new Error('Could not load the gallery from the local server.');
    }

    const { fontCss, props } = await response.json() as {
        fontCss: string;
        props: IGalleryData;
    };
    const stylesheet = document.createElement('style');
    stylesheet.textContent = fontCss;
    document.head.append(stylesheet);
    mountGallery(props, host);
};

void start().catch(error => {
    const root = document.getElementById('gallery');

    if (root) {
        root.textContent = error instanceof Error ? error.message : String(error);
    }
});
