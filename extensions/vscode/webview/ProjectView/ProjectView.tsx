import { useCallback, useEffect, useState, type ChangeEvent } from 'react';

import { ConfigEditor } from '../../../../src/gallery/ConfigEditor/ConfigEditor';
import { useUploads } from '../../../../src/gallery/GalleryApp/useUploads';
import { parseEditorConfig } from '../../../../src/gallery/ConfigEditor/ConfigEditor.config';
import { ReadOnlyGallery } from '../../../../src/gallery/ReadOnlyGallery/ReadOnlyGallery';
import { UploadDialog } from '../../../../src/gallery/UploadDialog/UploadDialog';
import { copyModes, defaultCopyMode } from '../../../../src/gallery/gallery-copy';

import type { IConfigFile } from '../../../../src/gallery/gallery-host';
import type { IViewState } from '../../view-state';
import type { createGalleryBridge } from '../gallery-bridge';

import styles from './ProjectView.module.css';

interface IProjectViewProps {
    state: IViewState;
    bridge: ReturnType<typeof createGalleryBridge>;
    send: (message: object) => void;
}

export const ProjectView = ({ state, bridge, send }: IProjectViewProps) => {
    const { isSidebar, isTrusted, label, isCollapsed, isBusy, hasDraft, epoch, query, incoming, section, notice } = state;
    const { host } = bridge;
    const [file, setFile] = useState<IConfigFile>();
    const [status, setStatus] = useState('');
    const tools = useUploads(host, () => { setStatus('Imported icons.'); }, setStatus);
    const hasProject = !!label;
    const canEdit = isTrusted && hasProject;
    const isSettings = !isSidebar && section === 'settings' && canEdit;
    const isLocked = isBusy || hasDraft;
    const showGallery = state.canBrowse && hasProject && !isSettings;
    const showCopy = canEdit && isSidebar;
    const showOpen = hasProject && (isSidebar || isSettings);
    const showAdvanced = canEdit && !isSettings;
    const canDrop = canEdit && !isLocked && !tools.isBusy;
    const isRestricted = !isTrusted;
    const showNotice = !label;
    const title = label || 'No project selected';
    const openLabel = isCollapsed ? 'Show Full Gallery' : 'Open Full Gallery';
    const className = isSidebar ? styles.Sidebar : styles.Editor;
    const copyMode = file ? parseEditorConfig(file.contents).gallery?.copyOnClick ?? defaultCopyMode : defaultCopyMode;
    const isCopyDisabled = isLocked || !file;
    const labels = { name: 'Icon name', constant: 'IconName reference', component: 'React component' };
    const options = copyModes.map(mode => { return <option key={mode} value={mode}>{labels[mode]}</option>; });

    const notify = useCallback((isDirty: boolean) => { send({ type: 'draft', isDirty }); }, [send]);
    const select = () => { send({ type: 'select' }); };
    const open = () => { send({ type: 'open' }); };
    const settings = () => { send({ type: 'settings' }); };
    const setup = () => { send({ type: 'setup' }); };
    const add = () => { send({ type: 'add' }); };
    const search = (value: string) => { send({ type: 'query', query: value }); };

    useEffect(() => {
        if (!showCopy) {
            return;
        }
        const abort = new AbortController();
        setFile(undefined);
        host.loadConfig(abort.signal).then(result => {
            parseEditorConfig(result.contents);
            if (!abort.signal.aborted) {
                setFile(result);
            }
        }).catch(error => {
            if (!abort.signal.aborted) {
                setStatus(error.message);
            }
        });
        return () => { abort.abort(); };
    }, [host, epoch, state.settingsRevision, showCopy]);

    useEffect(() => {
        if (incoming) {
            tools.update(incoming);
            send({ type: 'received' });
        }
    }, [incoming, send]);

    const changeCopy = async (event: ChangeEvent<HTMLSelectElement>) => {
        if (!file) {
            return;
        }
        const draft = parseEditorConfig(file.contents);
        const copyOnClick = event.currentTarget.value;
        const contents = JSON.stringify({ ...draft, gallery: { ...draft.gallery, copyOnClick } }, null, 2) + '\n';
        try {
            setFile(await host.saveConfig(contents, file.version));
            setStatus('Copy format saved.');
        } catch (error) {
            setStatus(error instanceof Error ? error.message : String(error));
        }
    };

    const generate = async () => {
        setStatus('Generating icons…');
        try {
            await bridge.generate();
            setStatus('Icons generated.');
        } catch (error) {
            setStatus(String(error));
        }
    };
    const handleDragOver = canDrop ? tools.handleDragOver : undefined;
    const handleDrop = canDrop ? tools.drop : undefined;

    return <main className={className} onDragOver={handleDragOver} onDrop={handleDrop} onDragLeave={tools.handleDragLeave}>
      <header>
        <div className={styles.Project}>
          <span title={title}>{title}</span>
          <button type="button" disabled={isLocked} onClick={select}>Select Project</button>
        </div>
        {showCopy && <label className={styles.Copy}>Copy on click
          <select value={copyMode} disabled={isCopyDisabled} onChange={changeCopy}>{options}</select>
        </label>}
        {showOpen && <button className={styles.Open} type="button" disabled={isLocked} onClick={open}>{openLabel}</button>}
        <div className={styles.Actions}>
          {canEdit && <button disabled={isLocked} onClick={add}>Add SVGs</button>}
          {canEdit && <button disabled={isLocked} onClick={generate}>Generate Icons</button>}
          {showAdvanced && <button disabled={isLocked} onClick={settings}>Settings</button>}
          {isTrusted && <button disabled={isLocked} onClick={setup}>Set Up Project</button>}
        </div>
      </header>
      {isRestricted && <p>Restricted Mode · Browsing only</p>}
      {showNotice && <p role="status">{notice}</p>}
      {isCollapsed && <p role="status">Gallery open in the editor.</p>}
      {status && <p role="status">{status}</p>}
      {isSettings && <ConfigEditor key={state.editorRevision} host={host} onDirtyChange={notify}/>}
      {showGallery && <ReadOnlyGallery key={epoch} host={host} initialQuery={query} onSearch={search} isCompact={isSidebar}/>}
      <UploadDialog uploads={tools.uploads} review={tools.review} warning={tools.warning} isBusy={tools.isBusy} error={tools.error}
          onRename={tools.handleRename} onRemove={tools.handleRemove} onCancel={tools.handleCancel} onReviewAgain={tools.reviewAgain} onConfirm={tools.confirm}/>
    </main>;
};
