export const formatDefaults = {
    fontTypes: ['woff2', 'woff', 'ttf', 'eot'],
    assetTypes: ['css', 'json', 'html']
};

export const parseEditorConfig = (contents: string): Record<string, unknown> => {
    const value: unknown = JSON.parse(contents.replace(/^\uFEFF/, ''));

    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error('Config must be a JSON object.');
    }

    const config = value as Record<string, unknown>;
    for (const key of ['react', 'gallery']) {
        const entry = config[key];

        if (entry !== undefined && (!entry || typeof entry !== 'object' || Array.isArray(entry))) {
            throw new Error(`${key} must be a JSON object.`);
        }
    }

    return config;
};

export const setFormatMode = (contents: string, field: keyof typeof formatDefaults, mode: string): string => {
    const config = parseEditorConfig(contents);

    if (mode === 'default') {
        delete config[field];
    } else if (mode === 'none') {
        config[field] = [];
    } else if (mode === 'custom') {
        config[field] = [...formatDefaults[field]];
    } else {
        throw new Error('Unknown format selection mode.');
    }

    return JSON.stringify(config, null, 2) + '\n';
};

export const editorFormatMode = (value: unknown, selected?: string): string => {
    if (selected !== undefined) {
        return selected;
    }

    if (Array.isArray(value)) {
        return value.length ? 'custom' : 'none';
    }

    return 'default';
};
