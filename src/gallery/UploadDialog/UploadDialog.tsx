import styles from './UploadDialog.module.css';

import { useEffect, useRef, type ChangeEvent, type MouseEvent, type SyntheticEvent } from 'react';

import type { IUpload, IUploadReview } from '../server/gallery-import';

interface IUploadDialogProps {
    uploads: readonly IUpload[];
    review: readonly (IUploadReview | undefined)[];
    isReviewed: boolean;
    destination?: string;
    isBusy: boolean;
    error: string;
    warning: string;
    onRename: (index: number, name: string) => void;
    onRemove: (index: number) => void;
    onCancel: () => void;
    onReviewAgain: () => void;
    onConfirm: () => void;
}

export const UploadDialog = ({ uploads, review, isReviewed, destination, isBusy, error, warning, onRename, onRemove, onCancel, onReviewAgain, onConfirm }: IUploadDialogProps) => {
    const dialog = useRef<HTMLDialogElement>(null);

    const isOpen = uploads.length > 0;

    useEffect(() => {
        if (isOpen) {
            dialog.current?.showModal();
        }
        else {
            dialog.current?.close();
        }
    }, [isOpen]);

    const handleCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
        event.preventDefault();

        if (!isBusy) {
            onCancel();
        }
    };

    const handleRename = (event: ChangeEvent<HTMLInputElement>) => { return onRename(Number(event.currentTarget.dataset.index), event.currentTarget.value); };

    const handleRemove = (event: MouseEvent<HTMLButtonElement>) => { return onRemove(Number(event.currentTarget.dataset.index)); };

    const rows = uploads.map((upload, index) => {
        const validation = review[index];
        const inputId = `filename-${index}`;

        const key = `${index}:${upload.original}`;
        const removeLabel = `Remove ${upload.original} from this import`;
        const hasError = Boolean(validation?.error);
        const shouldShowId = !!validation && !hasError;
        const isChecking = !validation && !error;
        const statusId = inputId + '-status';

        return (<div className={styles.ImportRow} key={key}>
          <label htmlFor={inputId}>{upload.original}</label>
          <div className={styles.FilenameControl}>
            <input id={inputId} aria-describedby={statusId} aria-invalid={hasError} disabled={isBusy} value={upload.name} data-index={index} onChange={handleRename}/>
            <span>.svg</span>
          </div>
          <div id={statusId} className={styles.RowStatus}>
            {isChecking && <span>Checking…</span>}
            {hasError && (<span role="alert">{validation?.error}</span>)}{shouldShowId && (<code>{validation?.id}</code>)}
          </div>
          <button type="button" disabled={isBusy} data-index={index} onClick={handleRemove} aria-label={removeLabel} title={removeLabel}>
            Remove
          </button>
        </div>);
    });
    const hasErrors = review.some(row => { return !row || Boolean(row.error); });
    const isConfirmDisabled = isBusy || !isReviewed || !isOpen || review.length !== uploads.length || hasErrors;
    const canRetry = !!error && !isBusy;
    const confirmLabel = isBusy ? 'Generating…' : 'Import SVGs';

    return (<dialog ref={dialog} className={styles.ImportDialog} aria-labelledby="import-title" onCancel={handleCancel}>
      <h2 id="import-title">Review SVG filenames</h2>
      <div className={styles.ImportRows}>
        {rows}
      </div>
      {destination && <p className={styles.Destination}>Destination: {destination}</p>}
      {warning && <p role="alert" className={styles.FormError}>{warning}</p>}
      {error && <p role="alert" className={styles.FormError}>{error}</p>}
      <footer>
        <button type="button" disabled={isBusy} onClick={onCancel}>Cancel</button>
        {canRetry && <button type="button" onClick={onReviewAgain}>Review again</button>}
        <button type="button" className={styles.Confirm} disabled={isConfirmDisabled} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </footer>
    </dialog>);
};
