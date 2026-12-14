import { randomUUID } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { readCodepoints } from './codepoints';
import { reactIconName } from './react-files';
import { fontPaths, readGalleryState } from './font-state';

import type { IIconFontConfig } from './index';
import type { IGalleryData } from './gallery/GalleryApp/GalleryApp.types';
import type { IGalleryOptions } from './project-config';

export interface IGalleryConfig extends IIconFontConfig {
    gallery?: IGalleryOptions;
}
export interface IGalleryBuild {
    revision: string;
    props: IGalleryData;
    fontCss: string;
    js: Uint8Array;
    css: Uint8Array | string;
}

async function present(path: string): Promise<boolean> {
    try {
        await access(path);
        return true;
    }
    catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
            throw error;
        }

        return false;
    }
}

export async function buildGallery(config: IGalleryConfig): Promise<IGalleryBuild> {
    const paths = fontPaths(config);
    const name = config.name ?? 're-svg-icons';
    const state = await readGalleryState(paths.galleryPath) ?? {
        codepoints: Object.fromEntries((config.assetTypes === undefined || config.assetTypes.includes('json') ? await readCodepoints(paths.manifest) : undefined) ?? []),
        batches: {}
    };
    const iconNames = config.reactComponent
        ? Object.fromEntries(Object.keys(state.codepoints).map(id => { return [reactIconName(id), id]; }))
        : undefined;
    const componentName = config.reactComponentName ?? 'Icon';
    const props: IGalleryData = { font: name, state, componentName: config.reactComponent ? componentName : undefined, iconNames, copyMode: config.gallery?.copyOnClick ?? 'name' };
    const fontFiles: string[] = [];
    for (const format of config.fontTypes ?? ['woff2', 'woff', 'ttf', 'eot']) {
        const filename = `${name}.${format}`;

        if (await present(join(config.outputDir, filename))) {
            fontFiles.push(filename);
        }
    }
    const sources = await Promise.all(fontFiles.map(async (filename) => {
        const extension = filename.slice(filename.lastIndexOf('.') + 1);
        const mime = extension === 'svg' ? 'image/svg+xml' : 'font/' + extension;
        const contents = await readFile(join(config.outputDir, filename));
        return 'url("data:' + mime + ';base64,' + contents.toString('base64') + '")';
    }));
    const fontCss = sources.length
        ? '@font-face { font-family: ' + JSON.stringify(name) + '; src: ' + sources.join(',') + '; }'
        : '';
    const styles = await readFile(join(__dirname, 'gallery-assets/app.css'), 'utf8');
    return {
        revision: randomUUID(),
        props,
        fontCss,
        js: Buffer.from('import { mountGallery } from "/gallery-app.js";\nmountGallery(' + JSON.stringify(props) + ');'),
        css: styles + '\n' + fontCss
    };
}
