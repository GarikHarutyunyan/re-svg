import { useEffect, useLayoutEffect, useMemo, useState } from 'react';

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

export const useGallery = (host: IReadOnlyGalleryHost) => {
    const [preview, setPreview] = useState<{ data: IGalleryData; face?: FontFace }>();
    const [request, setRequest] = useState(0);
    const [error, setError] = useState('');
    const [feedback, setFeedback] = useState('');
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
        const face = preview?.face;

        if (face) {
            document.fonts.add(face);
            return () => { document.fonts.delete(face); };
        }
    }, [preview]);

    const copy = async (id: string) => {
        if (!data) {
            return;
        }

        try {
            const text = await host.copyIcon(id, data);
            setFeedback(`Copied ${text}`);
        } catch {
            setFeedback(`Could not copy ${id}`);
        }
    };

    const refresh = () => { setRequest(value => { return value + 1; }); };

    return { data, icons, copy, feedback, setFeedback, family: preview?.face?.family, error, refresh };
};
