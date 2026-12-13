import { useEffect, useState, type FormEvent } from 'react';
import { copyModes, type GalleryCopyMode } from '../gallery-copy';

const copyModeLabels: Record<GalleryCopyMode, string> = {
  name: 'Raw icon name',
  constant: 'IconName reference',
  component: 'React component snippet'
};

interface ConfigFile {
  path: string;
  contents: string;
  version: string;
}

const configResponse = async (response: Response): Promise<ConfigFile> => {
  if (!response.ok) {
    const result = await response.json() as { error?: string };
    throw new Error(result.error ?? 'The configuration request failed.');
  }
  return response.json() as Promise<ConfigFile>;
};

export const ConfigEditor = () => {
  const [file, setFile] = useState<ConfigFile>();
  const [contents, setContents] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setError('');
    setStatus('');
    fetch('/api/config', { signal: abort.signal })
      .then(configResponse)
      .then(result => {
        if (abort.signal.aborted) return;
        setFile(result);
        setContents(result.contents);
      })
      .catch(reason => {
        if (!abort.signal.aborted) setError(reason instanceof Error ? reason.message : String(reason));
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [reload]);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file || loading || saving || contents === file.contents) return;
    setSaving(true);
    setError('');
    setStatus('');
    try {
      const response = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents, version: file.version })
      });
      const result = await configResponse(response);
      setFile(result);
      setContents(result.contents);
      setStatus('Config saved.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setSaving(false);
    }
  };

  let draft: Record<string, unknown> | undefined;
  try {
    const value: unknown = JSON.parse(contents.replace(/^\uFEFF/, ''));
    if (value && typeof value === 'object' && !Array.isArray(value)) draft = value as Record<string, unknown>;
  } catch {
    // Leave the JSON editable while a draft is incomplete.
  }
  const gallery = draft?.gallery;
  const galleryDraft = gallery && typeof gallery === 'object' && !Array.isArray(gallery)
    ? gallery as Record<string, unknown>
    : undefined;
  const copyMode = galleryDraft?.copyOnClick ?? 'name';
  const canSetCopyMode = draft !== undefined && (gallery === undefined || galleryDraft !== undefined);

  const updateContents = (next: string) => {
    setContents(next);
    setStatus('');
  };

  const busy = loading || saving;
  return (
    <section className="config-editor" aria-labelledby="config-heading">
      <h2 id="config-heading">Project config</h2>
      {file && <p className="config-path"><code>{file.path}</code></p>}
      <form onSubmit={event => void save(event)}>
        <label htmlFor="copy-on-click">Copy on click</label>
        <select
          id="copy-on-click"
          value={copyModes.find(mode => mode === copyMode) ?? ''}
          disabled={busy || !canSetCopyMode}
          onChange={event => {
            const copyOnClick = event.currentTarget.value;
            updateContents(JSON.stringify({ ...draft, gallery: { ...galleryDraft, copyOnClick } }, null, 2) + '\n');
          }}
        >
          <option value="" disabled>Choose a copy format</option>
          {copyModes.map(mode => <option key={mode} value={mode}>{copyModeLabels[mode]}</option>)}
        </select>
        <label htmlFor="config-contents">Config JSON</label>
        <textarea
          id="config-contents"
          value={contents}
          spellCheck={false}
          disabled={!file || busy}
          onChange={event => updateContents(event.currentTarget.value)}
        />
        {error && <p role="alert" className="form-error">{error}</p>}
        <p className="config-status" role="status">{loading ? 'Loading config…' : status}</p>
        <div className="config-actions">
          <button className="confirm" type="submit" disabled={!file || busy || contents === file.contents}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
          <button type="button" disabled={busy} onClick={() => setReload(count => count + 1)}>Reload from disk</button>
        </div>
      </form>
    </section>
  );
};
