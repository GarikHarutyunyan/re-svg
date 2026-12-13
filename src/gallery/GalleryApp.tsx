import { useEffect, useRef, useState, type ComponentType, type DragEvent } from 'react';
import { IconGrid } from './IconGrid';
import { UploadDialog } from './UploadDialog';
import { galleryCopyText, type GalleryCopyMode } from '../gallery-copy';
import { Icon as FontIcon } from '../react';
import type { Upload, UploadReview } from '../gallery-import';
import type { GalleryState } from '../font-state';

type ProjectIcon = ComponentType<{ iconName: string; 'aria-hidden'?: boolean }>;
export interface GalleryProps {
  font: string;
  state: GalleryState;
  ProjectIcon?: ProjectIcon;
  componentName: string;
  copyMode: GalleryCopyMode;
  projectIconNames?: Readonly<Record<string, string>>;
}
interface ImportResponse {
  rows?: UploadReview[];
  revision?: string;
  error?: string;
}

const submit = async (path: 'review' | 'import', uploads: Upload[], signal?: AbortSignal): Promise<ImportResponse> => {
  const response = await fetch(`/api/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(uploads),
    signal
  });
  const result = await response.json() as ImportResponse;
  if (!response.ok && !result.rows) throw new Error(result.error ?? 'The gallery request failed.');
  return result;
};

const refresh = async (revision: string) => {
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
};

export const GalleryApp = ({ font, state, ProjectIcon, componentName, copyMode, projectIconNames }: GalleryProps) => {
  const picker = useRef<HTMLInputElement>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [review, setReview] = useState<UploadReview[]>([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const icons = Object.keys(state.codepoints)
    .sort((a, b) => (state.batches[b] ?? 0) - (state.batches[a] ?? 0) || a.localeCompare(b));

  useEffect(() => {
    if (!uploads.length) return;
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

  const select = async (files: FileList) => {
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
  };

  const drop = (event: DragEvent<HTMLElement>) => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    setDragging(false);
    if (!uploads.length) void select(event.dataTransfer.files);
  };

  const update = (next: Upload[]) => {
    setError('');
    setReview([]);
    setUploads(next);
  };

  const confirm = async () => {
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
  };

  const copy = async (id: string) => {
    try {
      const text = galleryCopyText(id, copyMode, projectIconNames, ProjectIcon ? componentName : undefined);
      await navigator.clipboard.writeText(text);
      setFeedback(`Copied ${text}`);
    } catch {
      setFeedback(`Could not copy ${id}`);
    }
  };

  return (
    <section
      aria-label="Generated icons"
      className={dragging ? 'gallery is-dragging' : 'gallery'}
      onDragOver={event => {
        if (!uploads.length && event.dataTransfer.types.includes('Files')) {
          event.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={drop}
    >
      <div className="gallery-toolbar">
        <h2>Icons</h2>
        <p aria-live="polite">{feedback || `${icons.length} ${icons.length === 1 ? 'icon' : 'icons'}`}</p>
      </div>
      <input
        ref={picker}
        type="file"
        accept=".svg,image/svg+xml"
        multiple
        hidden
        onChange={event => {
          const selected = event.currentTarget.files;
          if (selected) void select(selected);
          event.currentTarget.value = '';
        }}
      />
      <IconGrid
        icons={icons}
        onAdd={() => picker.current?.click()}
        onCopy={id => void copy(id)}
        renderIcon={id => ProjectIcon
          ? <ProjectIcon iconName={id} aria-hidden />
          : <FontIcon iconName={id} codepoints={state.codepoints} fontFamily={font} />}
      />
      <UploadDialog
        uploads={uploads}
        review={review}
        busy={busy}
        error={error}
        onRename={(index, name) => update(uploads.map((item, i) => i === index ? { ...item, name } : item))}
        onRemove={index => update(uploads.filter((_, i) => i !== index))}
        onCancel={() => update([])}
        onConfirm={() => void confirm()}
      />
    </section>
  );
};
