import { useEffect, useState, type FormEvent } from 'react';

interface ConfigFile {
  path: string;
  contents: string;
  version: string;
}

async function configResponse(response: Response): Promise<ConfigFile> {
  if (!response.ok) {
    const result = await response.json() as { error?: string };
    throw new Error(result.error ?? 'The configuration request failed.');
  }
  return response.json() as Promise<ConfigFile>;
}

export function ConfigEditor() {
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

  async function save(event: FormEvent<HTMLFormElement>) {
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
  }

  const busy = loading || saving;
  return (
    <section className="config-editor" aria-labelledby="config-heading">
      <h2 id="config-heading">Project config</h2>
      {file && <p className="config-path"><code>{file.path}</code></p>}
      <form onSubmit={event => void save(event)}>
        <label htmlFor="config-contents">Config JSON</label>
        <textarea
          id="config-contents"
          value={contents}
          spellCheck={false}
          disabled={!file || busy}
          onChange={event => {
            setContents(event.currentTarget.value);
            setStatus('');
          }}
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
}
