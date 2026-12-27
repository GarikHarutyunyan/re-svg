import clsx from 'clsx';
import { useRef, type ChangeEvent } from 'react';

import { IconGrid } from '../IconGrid/IconGrid';
import { UploadDialog } from '../UploadDialog/UploadDialog';

import { useGallery } from './useGallery';

import type { IGalleryHost } from '../gallery-host';
import { useUploads } from './useUploads';

import styles from './GalleryApp.module.css';

interface IGalleryProps {
    host: IGalleryHost;
}

export const GalleryApp = ({ host }: IGalleryProps) => {
    const { data, family, icons, copy, feedback, setFeedback, refresh, error: loadError } = useGallery(host);

    const picker = useRef<HTMLInputElement>(null);

    const { uploads, review, isReviewed, warning, isDragging, isBusy, error, select, drop, confirm, reviewAgain,
        handleDragOver, handleDragLeave, handleRename, handleRemove, handleCancel } = useUploads(host, refresh, setFeedback);

    if (!data) {
        const isLoading = !loadError;

        return (<div role="status">
            {isLoading && 'Loading gallery...'}
            {loadError && <>{loadError} <button type="button" onClick={refresh}>Retry</button></>}
        </div>);
    }

    const { state, fontWarning } = data;

    const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
        const selected = event.currentTarget.files;

        if (selected) {
            void select(selected);
        }

        event.currentTarget.value = '';
    };

    const handleAdd = () => { return picker.current?.click(); };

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
      <IconGrid icons={icons} onAdd={handleAdd} onCopy={copy} codepoints={state.codepoints} family={family}/>
      <UploadDialog uploads={uploads} review={review} isReviewed={isReviewed} warning={warning} isBusy={isBusy} error={error} onRename={handleRename} onRemove={handleRemove} onCancel={handleCancel} onReviewAgain={reviewAgain} onConfirm={confirm}/>
    </section>);
};
