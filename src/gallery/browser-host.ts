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

export const refreshBrowserGallery = async (revision: string) => {
    const previous = document.querySelector<HTMLLinkElement>('#font-styles');
    const stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = `/build/${revision}/gallery.css`;
    await new Promise<void>((resolve, reject) => {
        stylesheet.onload = () => { return resolve(); };
        stylesheet.onerror = () => { return reject(new Error('The updated font stylesheet could not load.')); };
        document.head.append(stylesheet);
    });
    try {
        await import(/* @vite-ignore */ `/build/${revision}/gallery.js`);
        previous?.remove();
        stylesheet.id = 'font-styles';
    }
    catch (error) {
        stylesheet.remove();
        throw error;
    }
};

export const browserGalleryHost: IGalleryHost = {
    loadConfig: signal => { return request<IConfigFile>('/api/config', { signal }); },
    saveConfig: (contents, version) => { return request<IConfigFile>('/api/config', submit({ contents, version })); },
    reviewUploads: (uploads, signal) => { return request<IImportResponse>('/api/review', submit(uploads, signal)); },
    importIcons: uploads => { return request<IImportResponse>('/api/import', submit(uploads)); },
    refreshGallery: refreshBrowserGallery,
    copyText: text => { return navigator.clipboard.writeText(text); }
};
