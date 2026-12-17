import type { GalleryCopyMode } from '../../gallery-copy';

export interface IConfigDraft {
    inputDir?: string;
    outputDir?: string;
    name?: string;
    fontsUrl?: string;
    codepointsFile?: string;
    fontTypes?: string[];
    assetTypes?: string[];
    react?: { componentPath?: string; componentName?: string };
    gallery?: { copyOnClick?: GalleryCopyMode };
}
