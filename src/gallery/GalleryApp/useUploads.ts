import { useEffect, useState, type DragEvent } from 'react';

import type { IGalleryHost } from '../gallery-host';
import type { IUpload, IUploadReview } from '../server/upload-review';

export const useUploads = (host: IGalleryHost, refresh: () => void, setFeedback: (message: string) => void) => {
    const [version, setVersion] = useState('');
    const [uploads, setUploads] = useState<IUpload[]>([]);
    const [review, setReview] = useState<(IUploadReview | undefined)[]>([]);
    const [destination, setDestination] = useState('');
    const isReviewed = !!version;
    const [warning, setWarning] = useState('');
    const [isDragging, setIsDragging] = useState(false);
    const [isBusy, setIsBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!uploads.length) {
            return;
        }

        const abort = new AbortController();
        const timer = setTimeout(() => {
            host.reviewUploads(uploads, abort.signal)
                .then(result => {
                    if (!abort.signal.aborted) {
                        setDestination(result.destination ?? '');
                        setWarning(result.warning ?? '');
                        setVersion(result.version ?? '');
                        setReview(result.version ? result.rows ?? [] : []);
                    }
                })
                .catch(reason => {
                    if (!abort.signal.aborted) {
                        setError(String(reason.message ?? reason));
                    }
                });
        }, 150);

        return () => {
            clearTimeout(timer);
            abort.abort();
        };
    }, [uploads, host]);

    const select = async (files: FileList) => {
        if (!files.length || isBusy) {
            return;
        }

        setError('');
        setVersion('');
        setReview([]);
        setWarning('');
        setDestination('');
        try {
            if (files.length > 100 || Array.from(files).reduce((size, file) => { return size + file.size; }, 0) > 4 * 1024 * 1024) {
                throw new Error('Choose up to 100 files totaling 4 MB per batch.');
            }

            setUploads(await Promise.all(Array.from(files, async (file) => {
                return ({
                    original: file.name,
                    name: file.name.replace(/\.svg$/i, ''),
                    svg: await file.text()
                });
            })));
        }
        catch (reason) {
            setFeedback(reason instanceof Error ? reason.message : String(reason));
        }
    };

    const drop = (event: DragEvent<HTMLElement>) => {
        if (!event.dataTransfer.types.includes('Files')) {
            return;
        }

        event.preventDefault();
        setIsDragging(false);

        if (!uploads.length) {
            void select(event.dataTransfer.files);
        }
    };

    const update = (next: IUpload[], retained?: (IUploadReview | undefined)[]) => {
        // Keep unaffected rows visible, but only a fresh batch review can authorize import.
        setError('');
        setVersion('');
        setReview(retained ?? []);
        if (!retained || !next.length) {
            setWarning('');
            setDestination('');
        }
        setUploads(next);
    };

    const confirm = async () => {
        if (!isReviewed || isBusy) {
            return;
        }
        setIsBusy(true);
        setError('');
        try {
            const result = await host.importIcons(uploads, version);

            if (result.imported) {
                update([]);
                setFeedback('');
                refresh();
            }
            else {
                setReview(result.rows ?? []);
            }
        }
        catch (reason) {
            setReview([]);
            setVersion('');
            setError(reason instanceof Error ? reason.message : String(reason));
        }
        finally {
            setIsBusy(false);
        }
    };

    const handleDragOver = (event: DragEvent<HTMLElement>) => {
        if (!uploads.length && event.dataTransfer.types.includes('Files')) {
            event.preventDefault();
            setIsDragging(true);
        }
    };

    const handleDragLeave = (event: DragEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setIsDragging(false);
        }
    };

    const handleRename = (index: number, name: string) => {
        const next = uploads.map((item, i) => { return i === index ? { ...item, name } : item; });
        update(next, review.map((row, i) => { return i === index ? undefined : row; }));
    };

    const handleRemove = (index: number) => {
        const next = uploads.filter((_, i) => { return i !== index; });
        update(next, review.filter((_, i) => { return i !== index; }));
    };

    // A fresh batch reference restarts review without submitting or losing edited names.
    const reviewAgain = () => { update([...uploads]); };

    const handleCancel = () => { return update([]); };

    return { uploads, review, isReviewed, destination, warning, isDragging, isBusy, error, select, drop, update, confirm, reviewAgain,
        handleDragOver, handleDragLeave, handleRename, handleRemove, handleCancel };
};
