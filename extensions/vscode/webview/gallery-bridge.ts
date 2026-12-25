import { StaleCopyError } from '../../../src/gallery/gallery-copy';

import type { IGalleryHost } from '../../../src/gallery/gallery-host';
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
    const send = <T = unknown>(request: { type: string; [key: string]: unknown }, signal?: AbortSignal): Promise<T> => {
        return new Promise((resolve, reject) => {
            const id = crypto.randomUUID();
            // Never offer a retry while a generator may still be publishing files.
            const canRunGenerator = request.type === 'generate' || request.type === 'import';
            const timeout = request.type === 'directory' ? 180000 : 15000;
            const timer = canRunGenerator ? undefined : setTimeout(() => {
                finish(new Error('Gallery request timed out. Retry.'));
            }, timeout);
            const cancel = () => { finish(new DOMException('Aborted', 'AbortError')); };
            const finish: Finish = (error, value) => {
                clearTimeout(timer);
                signal?.removeEventListener('abort', cancel);
                pending.delete(id);

                if (error) {
                    reject(error);
                } else {
                    resolve(value as T);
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
    const host: IGalleryHost = {
        loadConfig: signal => { return send({ type: 'config' }, signal); },
        saveConfig: (contents, version) => { return send({ type: 'save', contents, version }); },
        pickDirectory: () => { return send({ type: 'directory' }); },
        reviewUploads: (uploads, signal) => { return send({ type: 'review', uploads }, signal); },
        importIcons: (uploads, version) => { return send({ type: 'import', uploads, version }); },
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

    const generate = () => { return send<void>({ type: 'generate' }); };
    return { host, receive, generate };
};
