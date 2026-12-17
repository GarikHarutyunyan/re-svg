import type { IIconFontConfig } from '../index';

// The React editor imports these values too. Keep this module free of Node dependencies.
export const supportedFonts = ['woff2', 'woff', 'ttf'] as const;

export const generationDefaults = {
    name: 're-svg-icons',
    outputDir: './src/generated/icons',
    fontTypes: ['woff2'],
    assetTypes: ['css'],
    fontsUrl: '.',
    reactComponentName: 'Icon'
} as const;

export function validateFormats(config: { fontTypes?: readonly string[]; assetTypes?: readonly string[] }) {
    for (const [key, allowed] of [['fontTypes', supportedFonts], ['assetTypes', ['css']]] as const) {
        const list = config[key];

        if (list !== undefined && (!Array.isArray(list) || list.some(value => { return !(allowed as readonly string[]).includes(value); }))) {
            throw new Error(`Unsupported ${key}. Choose only ${allowed.join(', ')} or use [] for none.`);
        }
    }
}

export function resolveGenerationConfig(config: IIconFontConfig) {
    const {
        inputDir, outputDir, codepointsFile,
        name = generationDefaults.name,
        fontTypes = generationDefaults.fontTypes,
        assetTypes = generationDefaults.assetTypes,
        fontsUrl = generationDefaults.fontsUrl,
        reactComponent, reactComponentName
    } = config;
    validateFormats({ fontTypes, assetTypes });
    const base = { inputDir, outputDir, codepointsFile, name, fontsUrl, fontTypes: [...fontTypes] };

    if (reactComponent === undefined) {
        if (reactComponentName !== undefined) {
            throw new Error('reactComponentName requires a reactComponent path. In a config file, set react.componentPath.');
        }

        return { ...base, assetTypes: [...assetTypes], reactComponent, reactComponentName };
    }

    return {
        ...base,
        assetTypes: [...new Set([...assetTypes, 'css'])],
        reactComponent,
        reactComponentName: reactComponentName ?? generationDefaults.reactComponentName
    };
}

export type ResolvedGenerationConfig = ReturnType<typeof resolveGenerationConfig>;
