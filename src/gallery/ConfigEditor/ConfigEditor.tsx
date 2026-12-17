import { useState, type ChangeEvent, type MouseEvent } from 'react';

import { copyModes, defaultCopyMode, type GalleryCopyMode } from '../../gallery-copy';
import { generationDefaults, supportedFonts } from '../../generation-config';
import { useProjectConfig } from './useProjectConfig';

import type { IGalleryHost } from '../gallery-host';

import styles from '../gallery.module.css';

const copyModeLabels: Record<GalleryCopyMode, string> = {
    name: 'Raw icon name',
    constant: 'IconName reference',
    component: 'React component snippet'
};

const fields = [
    { key: 'inputDir', label: 'SVG input folder', placeholder: './icons' },
    { key: 'outputDir', label: 'Generated output folder', placeholder: generationDefaults.outputDir },
    { key: 'name', label: 'Font family name', placeholder: generationDefaults.name },
    { key: 'fontsUrl', label: 'Font URL prefix', placeholder: generationDefaults.fontsUrl },
    { key: 'codepointsFile', label: 'Saved codepoints file', placeholder: 'Default inside the output folder' },
    { key: 'componentPath', label: 'React component path', placeholder: './src/components/Icon.tsx', group: 'react' },
    { key: 'componentName', label: 'React component name', placeholder: generationDefaults.reactComponentName, group: 'react' }
] as const;

interface IConfigEditorProps {
    host: IGalleryHost;
}

export const ConfigEditor = ({ host }: IConfigEditorProps) => {
    const { file, draft, dirty, loading, saving, error, status, setError, save, update, handleReload } = useProjectConfig(host);

    const [picking, setPicking] = useState(false);

    const fonts = draft.fontTypes ?? [...generationDefaults.fontTypes];

    const handleFieldChange = (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = event.currentTarget;

        if (name === 'copyOnClick') {
            update({ ...draft, gallery: { copyOnClick: value as GalleryCopyMode } });
        } else if (name === 'componentPath' || name === 'componentName') {
            update({ ...draft, react: { ...draft.react, [name]: value || undefined } });
        } else {
            update({ ...draft, [name]: name === 'fontsUrl' ? value : value || undefined });
        }
    };

    const toggleFont = (event: ChangeEvent<HTMLInputElement>) => {
        const { checked, value } = event.currentTarget;
        const fontTypes = checked ? [...fonts, value] : fonts.filter(font => { return font !== value; });
        update({ ...draft, fontTypes });
    };

    const resetFormats = () => { update({ ...draft, fontTypes: undefined, assetTypes: undefined }); };

    const toggleCss = (event: ChangeEvent<HTMLInputElement>) => {
        update({ ...draft, assetTypes: event.currentTarget.checked ? ['css'] : [] });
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
                update({ ...draft, [field]: selected });
            }
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : String(reason));
        } finally {
            setPicking(false);
        }
    };

    const busy = loading || saving || picking;
    const reactEnabled = Boolean(draft.react?.componentPath);

    return (<section className={styles['config-editor']} aria-labelledby="config-heading">
      <h2 id="config-heading">Project config</h2>
      {file && <p className={styles['config-path']}><code>{file.path}</code></p>}
      <form onSubmit={save}>
        <fieldset disabled={!file || busy}>
          <legend>Generation settings</legend>
          <p className={styles['config-help']}>Paste a folder path. The input folder must exist. Generation creates missing output folders. Relative paths start at the config file. Leave the output folder blank to use the default in the directory where you started the gallery.</p>
          {fields.map(field => {
              const key = field.key;
              const value = 'group' in field ? draft.react?.[field.key] : draft[field.key];
              const folder = key === 'inputDir' || key === 'outputDir';
              return (<div key={key}>
                <label htmlFor={key}>{field.label}</label>
                <input id={key} name={key} value={value ?? ''} placeholder={field.placeholder}
                    required={key === 'inputDir'} onChange={handleFieldChange}/>
                {folder && host.pickDirectory && <button type="button" aria-label={'Browse ' + field.label} data-field={key} onClick={handlePickDirectory}>Browse</button>}
              </div>);
          })}
          <fieldset className={styles.formats}>
            <legend>Font formats and stylesheet</legend>
            {supportedFonts.map(font => {
                return <label key={font}><input type="checkbox" value={font} checked={fonts.includes(font)} onChange={toggleFont}/> {font.toUpperCase()}</label>;
            })}
            <label><input type="checkbox" checked={reactEnabled || draft.assetTypes?.length !== 0}
                disabled={reactEnabled} onChange={toggleCss}/> CSS</label>
            <button type="button" onClick={resetFormats}>Use defaults</button>
          </fieldset>
          <p className={styles['config-help']}>Defaults are WOFF2 and CSS. React requires CSS. Use .tsx for TypeScript or .jsx for JavaScript. Existing React component files keep your edits. Update their imports when changing asset paths.</p>
          <label htmlFor="copy-on-click">Copy on click</label>
          <select id="copy-on-click" name="copyOnClick" value={draft.gallery?.copyOnClick ?? defaultCopyMode} onChange={handleFieldChange}>
            {copyModes.map(mode => { return <option key={mode} value={mode}>{copyModeLabels[mode]}</option>; })}
          </select>
        </fieldset>
        {file?.warning && <p role="alert" className={styles['form-error']}>{file.warning}</p>}
        {error && <p role="alert" className={styles['form-error']}>{error}</p>}
        <p className={styles['config-status']} role="status">{loading && 'Loading config…'}{!loading && status}</p>
        <div className={styles['config-actions']}>
          <button className={styles['confirm']} type="submit" disabled={!file || busy || !dirty}>
            {saving && 'Saving…'}{!saving && 'Save changes'}
          </button>
          <button type="button" disabled={busy} onClick={handleReload}>Reload from disk</button>
        </div>
      </form>
    </section>);
};
