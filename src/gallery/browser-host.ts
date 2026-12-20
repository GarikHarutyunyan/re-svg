import { iconClipboardText } from './gallery-copy';

import type { IGalleryHost, IConfigFile, IImportResponse } from './gallery-host';

const request = async <T,>(path: string, options?: RequestInit): Promise<T> => {
    const response = await fetch(path, options);
    const result = await response.json();

    if (!response.ok && !result.rows) {
        throw new Error(result.error ?? 'The gallery request failed.');
    }

    return result as T;
};

const submit = (body: unknown, signal?: AbortSignal) => {
    return ({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal
    });
};

export const browserGalleryHost: IGalleryHost = {
    loadConfig: signal => { return request<IConfigFile>('/api/config', { signal }); },
    saveConfig: (contents, version) => { return request<IConfigFile>('/api/config', submit({ contents, version })); },
    reviewUploads: (uploads, signal) => { return request<IImportResponse>('/api/review', submit(uploads, signal)); },
    importIcons: (uploads, version) => {
        const options = submit(uploads);

        return request<IImportResponse>('/api/import', {
            ...options, headers: { ...options.headers, 'If-Match': version }
        });
    },
    loadGallery: signal => { return request('/api/gallery', { signal }); },
    copyIcon: async (id, data) => {
        const text = iconClipboardText(data, id);
        await navigator.clipboard.writeText(text);

        return text;
    }
};
