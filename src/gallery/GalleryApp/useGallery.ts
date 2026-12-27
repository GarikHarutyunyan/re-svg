import { useEffect, useLayoutEffect, useMemo, useState } from 'react';

import { StaleCopyError } from '../gallery-copy';

import type { IReadOnlyGalleryHost } from '../gallery-host';
import type { IGalleryData } from './GalleryApp.types';

export const loadPreview = async (host: IReadOnlyGalleryHost, signal: AbortSignal) => {
    const data = await host.loadGallery(signal);
    signal.throwIfAborted();

    if (!data.fontUrl) {
        return { data, face: undefined };
    }

    const family = 're-svg-' + data.fontUrl.split('/').pop()!.split('.')[0];
    const face = new FontFace(family, 'url(' + JSON.stringify(data.fontUrl) + ')');
    await face.load();
    signal.throwIfAborted();
    return { data, face };
};

export const orderedIconIds = ({ codepoints, batches }: IGalleryData['state']) => {
    return Object.keys(codepoints).sort((a, b) => {
        return (batches[b] ?? 0) - (batches[a] ?? 0) || a.localeCompare(b);
    });
};

type CopyConfirmation = { id: string; sequence: number };

export const createCopyFeedback = (show: (message: string, confirmation?: CopyConfirmation) => void) => {
    let sequence = 0;
    let hasCopyFeedback = false;
    const setFeedback = (message: string) => {
        sequence++;
        hasCopyFeedback = false;
        show(message);
    };
    const reset = () => {
        sequence++;
        if (hasCopyFeedback) {
            hasCopyFeedback = false;
            show('');
        }
    };
    const copy = async (host: IReadOnlyGalleryHost, id: string, data: IGalleryData) => {
        const current = ++sequence;
        let message: string;
        let confirmation: CopyConfirmation | undefined;
        try {
            message = `Copied ${await host.copyIcon(id, data)}`;
            confirmation = { id, sequence: current };
        } catch (error) {
            message = error instanceof StaleCopyError ? error.message : `Could not copy ${id}`;
        }

        if (current === sequence) {
            hasCopyFeedback = true;
            show(message, confirmation);
        }
    };

    return { copy, reset, setFeedback };
};

export const useGallery = (host: IReadOnlyGalleryHost) => {
    const [preview, setPreview] = useState<{ data: IGalleryData; face?: FontFace }>();
    const [request, setRequest] = useState(0);
    const [error, setError] = useState('');
    const [{ feedback, confirmation }, showFeedback] = useState<{ feedback: string; confirmation?: CopyConfirmation }>({ feedback: '' });
    const [copyFeedback] = useState(() => {
        return createCopyFeedback((feedback, confirmation) => { showFeedback({ feedback, confirmation }); });
    });
    const data = preview?.data;
    const icons = useMemo(() => { return data ? orderedIconIds(data.state) : []; }, [data]);

    useEffect(() => {
        const abort = new AbortController();
        setError('');
        loadPreview(host, abort.signal).then(next => {
            if (!abort.signal.aborted) {
                setPreview(next);
            }
        }).catch(reason => {
            if (!abort.signal.aborted) {
                setError(reason instanceof Error ? reason.message : String(reason));
            }
        });

        return () => { abort.abort(); };
    }, [host, request]);

    useLayoutEffect(() => {
        copyFeedback.reset();
        const face = preview?.face;

        if (face) {
            document.fonts.add(face);
            return () => { document.fonts.delete(face); };
        }
    }, [preview, copyFeedback]);

    const copy = async (id: string) => {
        if (!data) {
            return;
        }

        await copyFeedback.copy(host, id, data);
    };

    const refresh = () => { setRequest(value => { return value + 1; }); };

    return { data, icons, copy, feedback, confirmation, setFeedback: copyFeedback.setFeedback, family: preview?.face?.family, error, refresh };
};
