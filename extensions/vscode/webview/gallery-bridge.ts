import { StaleCopyError } from '../../../src/gallery/gallery-copy';

import type { IReadOnlyGalleryHost } from '../../../src/gallery/gallery-host';
import type { IGalleryData } from '../../../src/gallery/GalleryApp/GalleryApp.types';

type Finish = (error?: Error, value?: unknown) => void;

export const createGalleryBridge = (postMessage: (message: object) => void) => {
    const pending = new Map<string, Finish>();
    const receive = (response: unknown) => {
        if (!response || typeof response !== 'object') {
            return;
        }

        const message = response as Record<string, unknown>;

        if (typeof message.id !== 'string') {
            return;
        }

        const finish = pending.get(message.id);
        finish?.(message.error ? new Error(String(message.error)) : undefined, message.result);
    };
    const send = (request: { type: 'snapshot' | 'load' } | { type: 'copy'; iconId: string; revision: number }, signal?: AbortSignal): Promise<unknown> => {
        return new Promise((resolve, reject) => {
            const id = crypto.randomUUID();
            const timer = setTimeout(() => { finish(new Error('Gallery request timed out. Retry.')); }, 15000);
            const cancel = () => { finish(new DOMException('Aborted', 'AbortError')); };
            const finish: Finish = (error, value) => {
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
            pending.set(id, finish);

            try {
                postMessage({ ...request, id });
            } catch (error) {
                finish(error instanceof Error ? error : new Error(String(error)));
            }
        });
    };
    let isInitial = true;
    const host: IReadOnlyGalleryHost = {
        loadGallery: async signal => {
            // Reuse the current revision on handoff. Refresh and Retry always read from disk.
            const type = isInitial ? 'snapshot' : 'load';
            isInitial = false;
            return await send({ type }, signal) as IGalleryData;
        },
        copyIcon: async (iconId, data) => {
            // The currently rendered preview can lag behind the latest load while its font decodes.
            if (!('revision' in data) || typeof data.revision !== 'number') {
                throw new Error('Missing gallery revision.');
            }

            const text = await send({ type: 'copy', iconId, revision: data.revision });

            if (text && typeof text === 'object' && 'code' in text && text.code === 'stale-copy') {
                throw new StaleCopyError();
            }

            if (typeof text !== 'string') {
                throw new Error('Missing clipboard confirmation.');
            }

            return text;
        }
    };

    return { host, receive };
};
