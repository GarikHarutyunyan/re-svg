import { useEffect, useState, type ChangeEvent, type MouseEvent } from 'react';

import { copyModeLabels, copyModes, defaultCopyMode, type GalleryCopyMode } from '../gallery-copy';
import { generationDefaults, supportedFonts } from '../../config/generation-config';
import { useProjectConfig } from './useProjectConfig';

import type { IGalleryHost } from '../gallery-host';

import styles from './ConfigEditor.module.css';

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
    onDirtyChange?: (isDirty: boolean) => void;
}

export const ConfigEditor = ({ host, onDirtyChange }: IConfigEditorProps) => {
    const { file, draft, isDirty, isLoading, isSaving, error, status, setError, save, update, handleReload } = useProjectConfig(host);

    useEffect(() => { onDirtyChange?.(isDirty); }, [isDirty, onDirtyChange]);

    const [isPicking, setIsPicking] = useState(false);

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
        const { checked: isChecked, value } = event.currentTarget;
        const fontTypes = isChecked ? [...fonts, value] : fonts.filter(font => { return font !== value; });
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

        setIsPicking(true);
        setError('');
        try {
            const selected = await host.pickDirectory(String(draft[field] ?? '.'));

            if (selected !== undefined) {
                update({ ...draft, [field]: selected });
            }
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : String(reason));
        } finally {
            setIsPicking(false);
        }
    };

    const isBusy = isLoading || isSaving || isPicking;
    const isReactEnabled = Boolean(draft.react?.componentPath);

    const isDisabled = !file || isBusy;
    const isSaveDisabled = isDisabled || !isDirty;
    const hasCss = isReactEnabled || draft.assetTypes?.length !== 0;
    const copyMode = draft.gallery?.copyOnClick ?? defaultCopyMode;
    const statusText = isLoading ? 'Loading config…' : status;
    const saveLabel = isSaving ? 'Saving…' : 'Save changes';
    const isExtension = Boolean(host.pickDirectory);
    const folderTitle = isExtension ? 'Folders' : 'Generation settings';
    const folderHelp = isExtension
        ? 'Paths are relative to the config file. The input folder must exist. Generation creates missing output folders.'
        : 'Paste a folder path. The input folder must exist. Generation creates missing output folders. Relative paths start at the config file. Leave the output folder blank to use the default in the directory where you started the gallery.';
    const inputs = Object.fromEntries(fields.map(field => {
        const key = field.key;
        const value = ('group' in field ? draft.react?.[field.key] : draft[field.key]) ?? '';
        const isRequired = key === 'inputDir';
        const canBrowse = Boolean(host.pickDirectory) && (isRequired || key === 'outputDir');
        const browseLabel = 'Browse ' + field.label;

        const fieldClass = canBrowse ? styles.Directory : undefined;
        return [key, <div key={key} className={fieldClass}>
          <label htmlFor={key}>{field.label}</label>
          <input id={key} name={key} value={value} placeholder={field.placeholder} required={isRequired} onChange={handleFieldChange}/>
          {canBrowse && <button type="button" aria-label={browseLabel} data-field={key} onClick={handlePickDirectory}>Browse</button>}
        </div>] as const;
    }));
    const isBrowser = !isExtension;
    const formatHelp = isExtension
        ? 'Defaults are WOFF2 and CSS. React requires CSS. Regenerate to apply format changes. Files for unchecked formats may remain on disk.'
        : 'Defaults are WOFF2 and CSS. React requires CSS. Use .tsx for TypeScript or .jsx for JavaScript. Existing React component files keep your edits. Update their imports when changing asset paths.';
    const fontOptions = supportedFonts.map(font => {
        const isChecked = fonts.includes(font);
        const label = font.toUpperCase();

        return <label key={font}><input type="checkbox" value={font} checked={isChecked} onChange={toggleFont}/> {label}</label>;
    });
    const copyOptions = copyModes.map(mode => {
        return <option key={mode} value={mode}>{copyModeLabels[mode]}</option>;
    });

    return (<section className={styles.ConfigEditor} aria-labelledby="config-heading">
      <h2 id="config-heading">Project config</h2>
      {file && <p className={styles.ConfigPath}><code>{file.path}</code></p>}
      <form onSubmit={save}>
        <fieldset disabled={isDisabled}>
          <legend>{folderTitle}</legend>
          <p className={styles.ConfigHelp}>{folderHelp}</p>
          {inputs.inputDir}
          {inputs.outputDir}
          {isExtension && <h3>Font output</h3>}
          {inputs.name}
          {inputs.fontsUrl}
          {inputs.codepointsFile}
          {isBrowser && inputs.componentPath}
          {isBrowser && inputs.componentName}
          <fieldset className={styles.Formats}>
            <legend>Font formats and stylesheet</legend>
            {fontOptions}
            <label><input type="checkbox" checked={hasCss}
                disabled={isReactEnabled} onChange={toggleCss}/> CSS</label>
            <button type="button" onClick={resetFormats}>Use defaults</button>
          </fieldset>
          <p className={styles.ConfigHelp}>{formatHelp}</p>
          {isExtension && <h3>React</h3>}
          {isExtension && inputs.componentPath}
          {isExtension && inputs.componentName}
          {isExtension && <p className={styles.ConfigHelp}>Use .tsx for TypeScript or .jsx for JavaScript. Existing components keep your edits. Update imports when changing asset paths.</p>}
          {isExtension && <h3>Gallery</h3>}
          <label htmlFor="copy-on-click">Copy on click</label>
          <select id="copy-on-click" name="copyOnClick" value={copyMode} onChange={handleFieldChange}>
            {copyOptions}
          </select>
          {isExtension && <p className={styles.ConfigHelp}>Choose Save changes to apply this format to the project.</p>}
        </fieldset>
        {file?.warning && <p role="alert" className={styles.FormError}>{file.warning}</p>}
        {error && <p role="alert" className={styles.FormError}>{error}</p>}
        <p className={styles.ConfigStatus} role="status">{statusText}</p>
        <div className={styles.ConfigActions}>
          <button className={styles.Confirm} type="submit" disabled={isSaveDisabled}>
            {saveLabel}
          </button>
          <button type="button" disabled={isBusy} onClick={handleReload}>Reload from disk</button>
        </div>
      </form>
    </section>);
};
