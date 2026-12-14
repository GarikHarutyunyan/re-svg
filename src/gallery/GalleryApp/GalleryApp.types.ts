import type { GalleryCopyMode } from '../../gallery-copy';
import type { IGalleryState } from '../../font-state';

export interface IGalleryData {
    font: string;
    state: IGalleryState;
    componentName?: string;
    copyMode: GalleryCopyMode;
    iconNames?: Readonly<Record<string, string>>;
}
