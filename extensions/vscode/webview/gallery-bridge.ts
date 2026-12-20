import type { IReadOnlyGalleryHost } from '../../../src/gallery/gallery-host';
import type { IGalleryData } from '../../../src/gallery/GalleryApp/GalleryApp.types';

export const createGalleryBridge = (postMessage: (message: unknown) => void) => {
    let sequence = 0;
    const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
    const receive = (response: unknown) => {
        if (!response || typeof response !== 'object') {
            return;
        }

        const message = response as Record<string, unknown>;

        if (!Number.isSafeInteger(message.id)) {
            return;
        }

        const request = pending.get(message.id as number);

        if (message.error) {
            request?.reject(new Error(String(message.error)));
        } else {
            request?.resolve(message.result);
        }
    };
    const send = (type: string, text?: string, signal?: AbortSignal): Promise<unknown> => {
        return new Promise((resolve, reject) => {
            const id = sequence++;
            const timer = setTimeout(() => { finish(new Error('Gallery request timed out. Retry.')); }, 15000);
            const cancel = () => { finish(new DOMException('Aborted', 'AbortError')); };
            const finish = (error?: Error, value?: unknown) => {
                clearTimeout(timer);
                signal?.removeEventListener('abort', cancel);
                pending.delete(id);

                if (error) {
                    reject(error);
                } else {
                    resolve(value);
                }
            };

            if (signal?.aborted) {
                cancel();

                return;
            }

            signal?.addEventListener('abort', cancel, { once: true });
            pending.set(id, { resolve: value => { finish(undefined, value); }, reject: error => { finish(error); } });

            try {
                postMessage({ type, text, id });
            } catch (error) {
                finish(error instanceof Error ? error : new Error(String(error)));
            }
        });
    };
    const host: IReadOnlyGalleryHost = {
        loadGallery: async signal => { return await send('load', undefined, signal) as IGalleryData; },
        copyText: async text => { await send('copy', text); }
    };

    return { host, receive };
};
