import styles from '../gallery.module.css';

import { useEffect, useRef, type ChangeEvent, type MouseEvent, type SyntheticEvent } from 'react';

import type { IUpload, IUploadReview } from '../../gallery-import';

interface IUploadDialogProps {
    uploads: readonly IUpload[];
    review: readonly IUploadReview[];
    busy: boolean;
    error: string;
    warning: string;
    onRename: (index: number, name: string) => void;
    onRemove: (index: number) => void;
    onCancel: () => void;
    onConfirm: () => void;
}

export const UploadDialog = ({ uploads, review, busy, error, warning, onRename, onRemove, onCancel, onConfirm }: IUploadDialogProps) => {
    const dialog = useRef<HTMLDialogElement>(null);

    const open = uploads.length > 0;

    useEffect(() => {
        if (open) {
            dialog.current?.showModal();
        }
        else {
            dialog.current?.close();
        }
    }, [open]);

    const handleCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
        event.preventDefault();

        if (!busy) {
            onCancel();
        }
    };

    const handleRename = (event: ChangeEvent<HTMLInputElement>) => { return onRename(Number(event.currentTarget.dataset.index), event.currentTarget.value); };

    const handleRemove = (event: MouseEvent<HTMLButtonElement>) => { return onRemove(Number(event.currentTarget.dataset.index)); };

    return (<dialog ref={dialog} className={styles['import-dialog']} aria-labelledby="import-title" onCancel={handleCancel}>
      <h2 id="import-title">Review SVG filenames</h2>
      <div className={styles['import-rows']}>
        {uploads.map((upload, index) => {
            const validation = review[index];
            const inputId = `filename-${index}`;
            return (<div className={styles['import-row']} key={`${index}:${upload.original}`}>
              <label htmlFor={inputId}>{upload.original}</label>
              <div className={styles['filename-control']}>
                <input id={inputId} disabled={busy} value={upload.name} data-index={index} onChange={handleRename}/>
                <span>.svg</span>
              </div>
              <div className={styles['row-status']}>
                {(validation?.error) && (<span role="alert">{validation.error}</span>)}{!(validation?.error) && (<code>{validation?.id}</code>)}
              </div>
              <button type="button" disabled={busy} data-index={index} onClick={handleRemove} aria-label={`Remove ${upload.original}`}>
                Remove
              </button>
            </div>);
        })}
      </div>
      {warning && <p role="alert" className={styles['form-error']}>{warning}</p>}
      {error && <p role="alert" className={styles['form-error']}>{error}</p>}
      <footer>
        <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>
        <button type="button" className={styles['confirm']} disabled={busy || !open || review.length !== uploads.length || review.some(row => { return row.error; })} onClick={onConfirm}>
          {(busy) && ('Generating…')}{!(busy) && ('Import SVGs')}
        </button>
      </footer>
    </dialog>);
};
