import type { GalleryCopyMode } from '../gallery-copy';
import type { IGalleryState } from '../../generator/font-state';

export interface IGalleryData {
    font: string;
    fontWarning?: string;
    fontUrl?: string;
    state: Pick<IGalleryState, 'codepoints' | 'batches'>;
    componentName?: string;
    copyMode: GalleryCopyMode;
    iconNamesById?: Readonly<Record<string, string>>;
}
