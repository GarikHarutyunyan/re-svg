import { createElement as h, useEffect, useRef, useState, type ComponentType, type DragEvent, type SyntheticEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { Icon as FontIcon } from './react';
import type { Upload, UploadReview } from './gallery-import';
import type { GalleryState } from './font-state';

type ProjectIcon = ComponentType<{ iconName: string; 'aria-hidden'?: boolean }>;
interface GalleryProps {
  font: string;
  state: GalleryState;
  ProjectIcon?: ProjectIcon;
}
interface ImportResponse {
  rows?: UploadReview[];
  revision?: string;
  error?: string;
}

async function submit(path: 'review' | 'import', uploads: Upload[], signal?: AbortSignal): Promise<ImportResponse> {
  const response = await fetch(`/api/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(uploads),
    signal
  });
  const result = await response.json() as ImportResponse;
  if (!response.ok && !result.rows) throw new Error(result.error ?? 'The gallery request failed.');
  return result;
}

async function refresh(revision: string) {
  const previous = document.querySelector<HTMLLinkElement>('#font-styles');
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = `/build/${revision}/gallery.css`;
  await new Promise<void>((resolve, reject) => {
    stylesheet.onload = () => resolve();
    stylesheet.onerror = () => reject(new Error('The updated font stylesheet could not load.'));
    document.head.append(stylesheet);
  });
  try {
    await import(`/build/${revision}/gallery.js`);
    previous?.remove();
    stylesheet.id = 'font-styles';
  } catch (error) {
    stylesheet.remove();
    throw error;
  }
}

function Gallery({ font, state, ProjectIcon }: GalleryProps) {
  const picker = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [review, setReview] = useState<UploadReview[]>([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const icons = Object.keys(state.codepoints)
    .sort((a, b) => (state.batches[b] ?? 0) - (state.batches[a] ?? 0) || a.localeCompare(b));

  useEffect(() => {
    if (uploads.length === 0) {
      dialog.current?.close();
      return;
    }
    if (!dialog.current?.open) dialog.current?.showModal();
    const abort = new AbortController();
    const timer = setTimeout(() => {
      submit('review', uploads, abort.signal)
        .then(result => setReview(result.rows ?? []))
        .catch(reason => { if (!abort.signal.aborted) setError(String(reason.message ?? reason)); });
    }, 150);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [uploads]);

  async function select(files: FileList) {
    if (!files.length || busy) return;
    setError('');
    setReview([]);
    try {
      if (files.length > 100 || Array.from(files).reduce((size, file) => size + file.size, 0) > 4 * 1024 * 1024) {
        throw new Error('Choose up to 100 files totaling 4 MB per batch.');
      }
      setUploads(await Promise.all(Array.from(files, async file => ({
        original: file.name,
        name: file.name.replace(/\.svg$/i, ''),
        svg: await file.text()
      }))));
    } catch (reason) {
      setFeedback(reason instanceof Error ? reason.message : String(reason));
    }
  }

  function drop(event: DragEvent<HTMLElement>) {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    setDragging(false);
    if (!uploads.length) void select(event.dataTransfer.files);
  }

  function update(next: Upload[]) {
    setError('');
    setReview([]);
    setUploads(next);
  }

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      const result = await submit('import', uploads);
      if (result.revision) await refresh(result.revision);
      else setReview(result.rows ?? []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  }

  async function copy(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      setFeedback(`Copied ${id}`);
    } catch {
      setFeedback(`Could not copy ${id}`);
    }
  }

  const rows = uploads.map((upload, index) => {
    const validation = review[index];
    const inputId = `filename-${index}`;
    return h('div', { className: 'import-row', key: `${index}:${upload.original}` },
      h('label', { htmlFor: inputId }, upload.original),
      h('div', { className: 'filename-control' },
        h('input', {
          id: inputId,
          disabled: busy,
          value: upload.name,
          onChange: event => {
            const name = event.currentTarget.value;
            update(uploads.map((item, i) => i === index ? { ...item, name } : item));
          }
        }),
        h('span', null, '.svg')
      ),
      h('div', { className: 'row-status' },
        validation?.error ? h('span', { role: 'alert' }, validation.error) : h('code', null, validation?.id)
      ),
      h('button', {
        type: 'button',
        disabled: busy,
        onClick: () => update(uploads.filter((_, i) => i !== index)),
        'aria-label': `Remove ${upload.original}`
      }, 'Remove')
    );
  });

  return h('section', {
    'aria-label': 'Generated icons',
    className: dragging ? 'gallery is-dragging' : 'gallery',
    onDragOver: (event: DragEvent<HTMLElement>) => {
      if (!uploads.length && event.dataTransfer.types.includes('Files')) {
        event.preventDefault();
        setDragging(true);
      }
    },
    onDragLeave: (event: DragEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
    },
    onDrop: drop
  },
    h('div', { className: 'gallery-toolbar' },
      h('h2', null, 'Icons'),
      h('p', { 'aria-live': 'polite' }, feedback || `${icons.length} ${icons.length === 1 ? 'icon' : 'icons'}`)
    ),
    h('input', {
      ref: picker, type: 'file', accept: '.svg,image/svg+xml', multiple: true, hidden: true,
      onChange: event => {
        const selected = event.currentTarget.files;
        if (selected) void select(selected);
        event.currentTarget.value = '';
      }
    }),
    h('div', { className: 'icon-grid' },
      h('button', {
        className: 'icon-tile add-tile', type: 'button', 'aria-label': 'Add SVG icons',
        onClick: () => picker.current?.click()
      }, h('span', { className: 'glyph', 'aria-hidden': true }, '+'), h('span', null, 'Add SVGs')),
      icons.map(id => h('button', {
        className: 'icon-tile', key: id, type: 'button', onClick: () => void copy(id), title: `Copy ${id}`
      },
        h('span', { className: 'glyph', 'aria-hidden': true },
          ProjectIcon ? h(ProjectIcon, { iconName: id, 'aria-hidden': true })
            : h(FontIcon, { iconName: id, codepoints: state.codepoints, fontFamily: font })
        ),
        h('span', null, id)
      ))
    ),
    h('dialog', {
      ref: dialog, className: 'import-dialog', 'aria-labelledby': 'import-title',
      onCancel: (event: SyntheticEvent<HTMLDialogElement>) => {
        event.preventDefault();
        if (!busy) update([]);
      }
    },
      h('h2', { id: 'import-title' }, 'Review SVG filenames'),
      h('div', { className: 'import-rows' }, rows),
      error && h('p', { role: 'alert', className: 'form-error' }, error),
      h('footer', null,
        h('button', { type: 'button', disabled: busy, onClick: () => update([]) }, 'Cancel'),
        h('button', {
          type: 'button', className: 'confirm',
          disabled: busy || !uploads.length || review.length !== uploads.length || review.some(row => row.error),
          onClick: () => void confirm()
        }, busy ? 'Generating…' : 'Import SVGs')
      )
    )
  );
}

export function mountGallery(props: GalleryProps): void {
  const mount = document.getElementById('gallery') as HTMLElement & { unmountGallery?: () => void };
  mount.unmountGallery?.();
  const root = createRoot(mount);
  mount.unmountGallery = () => root.unmount();
  root.render(h(Gallery, props));
}
