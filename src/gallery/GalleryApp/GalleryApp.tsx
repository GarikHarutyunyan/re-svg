import clsx from 'clsx';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';

import { galleryCopyText } from '../gallery-copy';
import { Icon as FontIcon } from '../../react';
import { IconGrid } from '../IconGrid/IconGrid';
import { UploadDialog } from '../UploadDialog/UploadDialog';

import { useGallery } from './useGallery';

import type { IGalleryHost } from '../gallery-host';
import type { IUpload, IUploadReview } from '../server/gallery-import';

import styles from './GalleryApp.module.css';

interface IGalleryProps {
    host: IGalleryHost;
}

export const GalleryApp = ({ host }: IGalleryProps) => {
    const { data, family, refresh, error: loadError } = useGallery(host);

    const picker = useRef<HTMLInputElement>(null);

    const [version, setVersion] = useState('');
    const [uploads, setUploads] = useState<IUpload[]>([]);
    const [review, setReview] = useState<IUploadReview[]>([]);
    const [warning, setWarning] = useState('');
    const [isDragging, setIsDragging] = useState(false);
    const [isBusy, setIsBusy] = useState(false);
    const [error, setError] = useState('');
    const [feedback, setFeedback] = useState('');

    useEffect(() => {
        if (!uploads.length) {
            return;
        }

        const abort = new AbortController();
        const timer = setTimeout(() => {
            host.reviewUploads(uploads, abort.signal)
                .then(result => {
                    if (!abort.signal.aborted) {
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

    const update = (next: IUpload[]) => {
        setError('');
        setVersion('');
        setReview([]);
        setWarning('');
        setUploads(next);
    };

    const confirm = async () => {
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

    if (!data) {
        const isLoading = !loadError;

        return (<div role="status">
            {isLoading && 'Loading gallery...'}
            {loadError && <>{loadError} <button type="button" onClick={refresh}>Retry</button></>}
        </div>);
    }

    const { state, fontWarning, componentName, copyMode, iconNames } = data;
    const icons = Object.keys(state.codepoints)
        .sort((a, b) => { return (state.batches[b] ?? 0) - (state.batches[a] ?? 0) || a.localeCompare(b); });

    const copy = async (id: string) => {
        try {
            const text = galleryCopyText(id, copyMode, iconNames, componentName);
            await host.copyText(text);
            setFeedback(`Copied ${text}`);
        }
        catch {
            setFeedback(`Could not copy ${id}`);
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

    const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
        const selected = event.currentTarget.files;

        if (selected) {
            void select(selected);
        }

        event.currentTarget.value = '';
    };

    const handleAdd = () => { return picker.current?.click(); };

    const handleRename = (index: number, name: string) => { return update(uploads.map((item, i) => { return i === index ? { ...item, name } : item; })); };

    const handleRemove = (index: number) => { return update(uploads.filter((_, i) => { return i !== index; })); };

    const handleCancel = () => { return update([]); };

    const renderIcon = (id: string) => { return family && <FontIcon iconName={id} codepoints={state.codepoints} fontFamily={family}/>; };

    const iconCount = icons.length + ' ' + (icons.length === 1 ? 'icon' : 'icons');
    const summary = feedback || iconCount;
    const galleryClassName = clsx(styles.Gallery, isDragging && styles.IsDragging);

    return (<section aria-label="Generated icons" className={galleryClassName} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={drop}>
      <div className={styles.GalleryToolbar}>
        <h2>Icons</h2>
        <p aria-live="polite">{summary}</p>
      </div>
      {loadError && <p role="alert">SVGs saved. Gallery refresh failed. {loadError} <button type="button" onClick={refresh}>Retry refresh</button></p>}
      {fontWarning && <p role="alert" className={styles.FormError}>{fontWarning}</p>}
      <input ref={picker} type="file" accept=".svg,image/svg+xml" multiple hidden onChange={handleFileChange}/>
      <IconGrid icons={icons} onAdd={handleAdd} onCopy={copy} renderIcon={renderIcon}/>
      <UploadDialog uploads={uploads} review={review} warning={warning} isBusy={isBusy} error={error} onRename={handleRename} onRemove={handleRemove} onCancel={handleCancel} onConfirm={confirm}/>
    </section>);
};
