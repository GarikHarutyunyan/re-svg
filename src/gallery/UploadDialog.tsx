import { useEffect, useRef } from 'react';
import type { Upload, UploadReview } from '../gallery-import';

interface UploadDialogProps {
  uploads: readonly Upload[];
  review: readonly UploadReview[];
  busy: boolean;
  error: string;
  onRename: (index: number, name: string) => void;
  onRemove: (index: number) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export const UploadDialog = ({ uploads, review, busy, error, onRename, onRemove, onCancel, onConfirm }: UploadDialogProps) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const open = uploads.length > 0;

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      className="import-dialog"
      aria-labelledby="import-title"
      onCancel={event => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <h2 id="import-title">Review SVG filenames</h2>
      <div className="import-rows">
        {uploads.map((upload, index) => {
          const validation = review[index];
          const inputId = `filename-${index}`;
          return (
            <div className="import-row" key={`${index}:${upload.original}`}>
              <label htmlFor={inputId}>{upload.original}</label>
              <div className="filename-control">
                <input
                  id={inputId}
                  disabled={busy}
                  value={upload.name}
                  onChange={event => onRename(index, event.currentTarget.value)}
                />
                <span>.svg</span>
              </div>
              <div className="row-status">
                {validation?.error ? <span role="alert">{validation.error}</span> : <code>{validation?.id}</code>}
              </div>
              <button type="button" disabled={busy} onClick={() => onRemove(index)} aria-label={`Remove ${upload.original}`}>
                Remove
              </button>
            </div>
          );
        })}
      </div>
      {error && <p role="alert" className="form-error">{error}</p>}
      <footer>
        <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>
        <button
          type="button"
          className="confirm"
          disabled={busy || !open || review.length !== uploads.length || review.some(row => row.error)}
          onClick={onConfirm}
        >
          {busy ? 'Generating…' : 'Import SVGs'}
        </button>
      </footer>
    </dialog>
  );
};
