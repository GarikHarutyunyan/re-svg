export const copyModes = ['name', 'constant', 'component'] as const;
export type GalleryCopyMode = typeof copyModes[number];
export const defaultCopyMode: GalleryCopyMode = 'name';

export const galleryCopyText = (id: string, mode: GalleryCopyMode, iconNames?: Readonly<Record<string, string>>, componentName?: string): string => {
    if (mode === 'name' || !iconNames) {
        return id;
    }

    const key = Object.keys(iconNames).find(name => { return iconNames[name] === id; });

    if (key === undefined) {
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
