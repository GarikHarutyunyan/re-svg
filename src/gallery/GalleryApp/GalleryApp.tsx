import styles from '../gallery.module.css';

import type { IGalleryHost } from '../gallery-host';

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';

import { IconGrid } from '../IconGrid/IconGrid';
import { UploadDialog } from '../UploadDialog/UploadDialog';
import { galleryCopyText } from '../../gallery-copy';
import { Icon as FontIcon } from '../../react';

import type { IUpload, IUploadReview } from '../../gallery-import';
import type { IGalleryData } from './GalleryApp.types';

interface IGalleryProps extends IGalleryData {
    host: IGalleryHost;
}

export const GalleryApp = ({ font, state, componentName, copyMode, iconNames, host }: IGalleryProps) => {
    const picker = useRef<HTMLInputElement>(null);

    const [uploads, setUploads] = useState<IUpload[]>([]);

    const [review, setReview] = useState<IUploadReview[]>([]);

    const [dragging, setDragging] = useState(false);

    const [busy, setBusy] = useState(false);

    const [error, setError] = useState('');

    const [feedback, setFeedback] = useState('');

    const icons = Object.keys(state.codepoints)
        .sort((a, b) => { return (state.batches[b] ?? 0) - (state.batches[a] ?? 0) || a.localeCompare(b); });

    useEffect(() => {
        if (!uploads.length) {
            return;
        }

        const abort = new AbortController();
        const timer = setTimeout(() => {
            host.reviewUploads(uploads, abort.signal)
                .then(result => { return setReview(result.rows ?? []); })
                .catch(reason => { if (!abort.signal.aborted) {
                setError(String(reason.message ?? reason));
            } });
        }, 150);
        return () => {
            clearTimeout(timer);
            abort.abort();
        };
    }, [uploads, host]);

    const select = async (files: FileList) => {
        if (!files.length || busy) {
            return;
        }

        setError('');
        setReview([]);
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
        setDragging(false);

        if (!uploads.length) {
            void select(event.dataTransfer.files);
        }
    };

    const update = (next: IUpload[]) => {
        setError('');
        setReview([]);
        setUploads(next);
    };

    const confirm = async () => {
        setBusy(true);
        setError('');
        try {
            const result = await host.importIcons(uploads);

            if (result.revision) {
                await host.refreshGallery(result.revision);
            }
            else {
                setReview(result.rows ?? []);
            }
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : String(reason));
        }
        finally {
            setBusy(false);
        }
    };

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
            setDragging(true);
        }
    };

    const handleDragLeave = (event: DragEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setDragging(false);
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

    const renderIcon = (id: string) => { return <FontIcon iconName={id} codepoints={state.codepoints} fontFamily={font}/>; };

    const iconCount = icons.length + ' ' + (icons.length === 1 ? 'icon' : 'icons');
    return (<section aria-label="Generated icons" className={[styles.gallery, dragging && styles['is-dragging']].filter(Boolean).join(' ')} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={drop}>
      <div className={styles['gallery-toolbar']}>
        <h2>Icons</h2>
        <p aria-live="polite">{feedback || iconCount}</p>
      </div>
      <input ref={picker} type="file" accept=".svg,image/svg+xml" multiple hidden onChange={handleFileChange}/>
      <IconGrid icons={icons} onAdd={handleAdd} onCopy={copy} renderIcon={renderIcon}/>
      <UploadDialog uploads={uploads} review={review} busy={busy} error={error} onRename={handleRename} onRemove={handleRemove} onCancel={handleCancel} onConfirm={confirm}/>
    </section>);
};
