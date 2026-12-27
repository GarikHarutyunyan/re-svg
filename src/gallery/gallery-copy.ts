import type { IGalleryData } from './GalleryApp/GalleryApp.types';

export class StaleCopyError extends Error {
    constructor() {
        super('The gallery changed. Refresh before copying.');
    }
}

export const copyModes = ['name', 'constant', 'component'] as const;
export type GalleryCopyMode = typeof copyModes[number];
export const copyModeLabels: Record<GalleryCopyMode, string> = {
    name: 'Icon name',
    constant: 'IconName reference',
    component: 'React component'
};
export const defaultCopyMode: GalleryCopyMode = 'name';

export const galleryCopyText = (id: string, mode: GalleryCopyMode, iconNamesById?: Readonly<Record<string, string>>, componentName?: string): string => {
    const key = iconNamesById?.[id];

    if (mode === 'name' || typeof key !== 'string') {
        return id;
    }

    const reference = /^[$_\p{ID_Start}][$\u200c\u200d\p{ID_Continue}]*$/u.test(key)
        ? `IconName.${key}`
        : `IconName[${JSON.stringify(key)}]`;

    if (mode === 'constant') {
        return reference;
    }

    return componentName && /^[A-Z][\w$]*$/.test(componentName)
        ? `<${componentName} iconName={${reference}} />`
        : id;
};

export const iconClipboardText = (data: IGalleryData, id: unknown): string => {
    if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(data.state.codepoints, id)) {
        throw new Error('Unknown icon copy request. Refresh the gallery.');
    }

    return galleryCopyText(id, data.copyMode, data.iconNamesById, data.componentName);
};
