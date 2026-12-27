import type { IGalleryData } from './GalleryApp/GalleryApp.types';
import type { IUpload, IUploadReview } from './server/gallery-import';

export interface IConfigFile {
    path: string;
    contents: string;
    version: string;
    warning?: string;
}
export interface IImportResponse {
    destination?: string;
    version?: string;
    rows?: IUploadReview[];
    imported?: boolean;
    warning?: string;
    error?: string;
}
export interface IGalleryHost {
    /** Return a selected path (relative to the config or absolute), or undefined on cancellation. */
    pickDirectory?: (initialPath: string) => Promise<string | undefined>;
    loadConfig: (signal?: AbortSignal) => Promise<IConfigFile>;
    saveConfig: (contents: string, version: string) => Promise<IConfigFile>;
    reviewUploads: (uploads: IUpload[], signal?: AbortSignal) => Promise<IImportResponse>;
    importIcons: (uploads: IUpload[], version: string) => Promise<IImportResponse>;
    loadGallery: (signal?: AbortSignal) => Promise<IGalleryData>;
    copyIcon: (id: string, data: IGalleryData) => Promise<string>;
}

export type IReadOnlyGalleryHost = Pick<IGalleryHost, 'loadGallery' | 'copyIcon'>;
