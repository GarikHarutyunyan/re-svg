import styles from '../gallery.module.css';

import { parseEditorConfig, setFormatMode, editorFormatMode } from './ConfigEditor.config';

import type { IConfigFile, IGalleryHost } from '../gallery-host';

import { useEffect, useState, type ChangeEvent, type FormEvent, type MouseEvent } from 'react';

import { copyModes, type GalleryCopyMode } from '../../gallery-copy';

const copyModeLabels: Record<GalleryCopyMode, string> = {
    name: 'Raw icon name',
    constant: 'IconName reference',
    component: 'React component snippet'
};
interface IConfigEditorProps {
    host: IGalleryHost;
}

export const ConfigEditor = ({ host }: IConfigEditorProps) => {
    const [file, setFile] = useState<IConfigFile>();

    const [contents, setContents] = useState('');

    const [formatModes, setFormatModes] = useState<Record<string, string>>({});

    const [loading, setLoading] = useState(true);

    const [saving, setSaving] = useState(false);

    const [picking, setPicking] = useState(false);

    const [error, setError] = useState('');

    const [status, setStatus] = useState('');

    const [reload, setReload] = useState(0);

    useEffect(() => {
        const abort = new AbortController();
        setLoading(true);
        setError('');
        setStatus('');
        host.loadConfig(abort.signal)
            .then(result => {
            if (abort.signal.aborted) {
                return;
            }

            parseEditorConfig(result.contents);
            setFormatModes({});
            setFile(result);
            setContents(result.contents);
        })
            .catch(reason => {
            if (!abort.signal.aborted) {
                setError(reason instanceof Error ? reason.message : String(reason));
            }
        })
            .finally(() => {
            if (!abort.signal.aborted) {
                setLoading(false);
            }
        });
        return () => { return abort.abort(); };
    }, [reload, host]);

    const save = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (!file || loading || saving || contents === file.contents) {
            return;
        }

        setSaving(true);
        setError('');
        setStatus('');
        try {
            const result = await host.saveConfig(contents, file.version);
            parseEditorConfig(result.contents);
            setFormatModes({});
            setFile(result);
            setContents(result.contents);
            setStatus('Config saved.');
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : String(reason));
        }
        finally {
            setSaving(false);
        }
    };

    const draft = parseEditorConfig(contents || '{}');
    const react = (draft.react ?? {}) as Record<string, unknown>;
    const gallery = (draft.gallery ?? {}) as Record<string, unknown>;
    const fields = [
        { key: 'inputDir', label: 'SVG input folder', placeholder: './icons', required: true },
        { key: 'outputDir', label: 'Generated output folder', placeholder: './src/generated/icons' },
        { key: 'name', label: 'Font family name', placeholder: 're-svg-icons' },
        { key: 'fontTypes', label: 'Font formats', placeholder: 'woff2, woff, ttf, eot' },
        { key: 'assetTypes', label: 'Companion assets', placeholder: 'css, json, html' },
        { key: 'fontsUrl', label: 'Font URL prefix', placeholder: './' },
        { key: 'codepointsFile', label: 'Saved codepoints file', placeholder: 'Default inside the output folder' },
        { key: 'componentPath', label: 'React component path', placeholder: './src/components/Icon.tsx', group: 'react' },
        { key: 'componentName', label: 'React component name', placeholder: 'Icon', group: 'react' }
    ];

    const handleFieldChange = (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = event.currentTarget;
        const next = { ...draft };

        if (name === 'copyOnClick') {
            next.gallery = { ...gallery, copyOnClick: value };
        }
        else if (name === 'componentPath' || name === 'componentName') {
            const settings = {
                ...(draft.reactComponent === undefined ? {} : { componentPath: draft.reactComponent }),
                ...(draft.reactComponentName === undefined ? {} : { componentName: draft.reactComponentName }),
                ...react
            } as Record<string, unknown>;

            if (value) {
                settings[name] = value;
            }
            else {
                delete settings[name];
            }

            delete next.reactComponent;
            delete next.reactComponentName;
            next.react = settings;
        }
        else if (name === 'fontTypes' || name === 'assetTypes') {
            next[name] = value ? value.split(',').map(item => { return item.trim(); }) : [];
        }
        else if (value || name === 'fontsUrl') {
            next[name] = value;
        }
        else {
            delete next[name];
        }

        setContents(JSON.stringify(next, null, 2) + '\n');
        setStatus('');
        setError('');
    };

    const handlePickDirectory = async (event: MouseEvent<HTMLButtonElement>) => {
        const field = event.currentTarget.dataset.field;

        if (!host.pickDirectory || (field !== 'inputDir' && field !== 'outputDir')) {
            return;
        }

        setPicking(true);
        setError('');
        try {
            const selected = await host.pickDirectory(String(draft[field] ?? '.'));

            if (selected !== undefined) {
                setContents(current => {
                    const config = JSON.parse(current || '{}') as Record<string, unknown>;
                    return JSON.stringify({ ...config, [field]: selected }, null, 2) + '\n';
                });
                setStatus('');
            }
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : String(reason));
        } finally {
            setPicking(false);
        }
    };

    const handleFormatMode = (event: ChangeEvent<HTMLSelectElement>) => {
        const field = event.currentTarget.dataset.field;

        if (field !== 'fontTypes' && field !== 'assetTypes') {
            return;
        }

        const mode = event.currentTarget.value;
        setFormatModes(current => { return { ...current, [field]: mode }; });
        setContents(setFormatMode(contents, field, mode));
        setStatus('');
        setError('');
    };

    const handleReload = () => { return setReload(count => { return count + 1; }); };

    const fieldInputs = fields.map(field => {
        let raw = draft[field.key];

        if (field.group === 'react') {
            const legacyKey = field.key === 'componentPath' ? 'reactComponent' : 'reactComponentName';
            raw = react[field.key] ?? draft[legacyKey];
        }

        const isFormat = field.key === 'fontTypes' || field.key === 'assetTypes';
        const formatMode = editorFormatMode(raw, formatModes[field.key]);
        const showInput = !isFormat || formatMode === 'custom';
        const labelTarget = isFormat ? field.key + '-mode' : field.key;
        const value = Array.isArray(raw) ? raw.join(', ') : String(raw ?? '');
        return (<div className={styles['config-field']} key={field.key}>
                <label htmlFor={labelTarget}>{field.label}</label>
                {isFormat && <select id={labelTarget} data-field={field.key} value={formatMode} onChange={handleFormatMode}>
                  <option value="default">Use defaults</option>
                  <option value="custom">Choose formats</option>
                  <option value="none">None</option>
                </select>}
                {showInput && <input aria-label={field.label} id={field.key} name={field.key} value={value} placeholder={field.placeholder} required={field.required} aria-describedby={['inputDir', 'outputDir'].includes(field.key) && field.key + '-hint' || undefined} onChange={handleFieldChange}/>}
                {host.pickDirectory && (field.key === 'inputDir' || field.key === 'outputDir') && (
                    <button type="button" data-field={field.key} aria-label={'Browse ' + field.label} onClick={handlePickDirectory}>Browse</button>
                )}
                {field.key === 'inputDir' && <p id="inputDir-hint" className={styles['config-help']}>Paste a folder path, such as ./icons. The input folder must already exist.</p>}
                {field.key === 'outputDir' && <p id="outputDir-hint" className={styles['config-help']}>Use ./src/generated/icons or paste an absolute path. Missing output folders are created during generation.</p>}
              </div>);
    });
    const busy = loading || saving || picking;
    return (<section className={styles['config-editor']} aria-labelledby="config-heading">
      <h2 id="config-heading">Project config</h2>
      {file && <p className={styles['config-path']}><code>{file.path}</code></p>}
      <form onSubmit={save}>

        <fieldset disabled={!file || busy}>
          <legend>Generation settings</legend>
          <p className={styles['config-help']}>Folder paths are relative to the config file. Empty optional fields use their defaults.</p>
          {fieldInputs}
          <p className={styles['config-help']}>Separate formats and assets with commas. Use .tsx for TypeScript or .jsx for JavaScript. Existing React component files keep your edits. Update their imports when changing asset paths.</p>
          <label htmlFor="copy-on-click">Copy on click</label>
          <select id="copy-on-click" name="copyOnClick" value={String(gallery.copyOnClick ?? 'name')} onChange={handleFieldChange}>
            {copyModes.map(mode => { return <option key={mode} value={mode}>{copyModeLabels[mode]}</option>; })}
          </select>
        </fieldset>
        {error && <p role="alert" className={styles['form-error']}>{error}</p>}
        <p className={styles['config-status']} role="status">{(loading) && ('Loading config…')}{!(loading) && (status)}</p>
        <div className={styles['config-actions']}>
          <button className={styles['confirm']} type="submit" disabled={!file || busy || contents === file.contents}>
            {(saving) && ('Saving…')}{!(saving) && ('Save changes')}
          </button>
          <button type="button" disabled={busy} onClick={handleReload}>Reload from disk</button>
        </div>
      </form>
    </section>);
};
