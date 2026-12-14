import type { IUpload, IUploadReview } from '../gallery-import';

export interface IConfigFile {
    path: string;
    contents: string;
    version: string;
}
export interface IImportResponse {
    rows?: IUploadReview[];
    revision?: string;
    error?: string;
}
export interface IGalleryHost {
    /** Return a selected path (relative to the config or absolute), or undefined on cancellation. */
    pickDirectory?: (initialPath: string) => Promise<string | undefined>;
    loadConfig: (signal?: AbortSignal) => Promise<IConfigFile>;
    saveConfig: (contents: string, version: string) => Promise<IConfigFile>;
    reviewUploads: (uploads: IUpload[], signal?: AbortSignal) => Promise<IImportResponse>;
    importIcons: (uploads: IUpload[]) => Promise<IImportResponse>;
    refreshGallery: (revision: string) => Promise<void>;
    copyText: (text: string) => Promise<void>;
}
