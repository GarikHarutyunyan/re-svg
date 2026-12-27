import { useCallback, useEffect, useState, type ChangeEvent, type DragEvent } from 'react';

import { ConfigEditor } from '../../../../src/gallery/ConfigEditor/ConfigEditor';
import { useUploads } from '../../../../src/gallery/GalleryApp/useUploads';
import { parseEditorConfig } from '../../../../src/gallery/ConfigEditor/ConfigEditor.config';
import { ReadOnlyGallery } from '../../../../src/gallery/ReadOnlyGallery/ReadOnlyGallery';
import { UploadDialog } from '../../../../src/gallery/UploadDialog/UploadDialog';
import { copyModeLabels, copyModes, defaultCopyMode } from '../../../../src/gallery/gallery-copy';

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
    const [loadError, setLoadError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const retry = () => { setAttempt(value => { return value + 1; }); };
    const [status, setStatus] = useState('');
    const tools = useUploads(host, () => { setStatus('Imported icons.'); }, setStatus);
    const hasProject = !!label;
    const { needsSetup, generatorIssue } = state;
    const canEdit = isTrusted && hasProject && !needsSetup;
    const isSettings = !isSidebar && section === 'settings' && canEdit;
    const isLocked = isBusy || hasDraft;
    const showGallery = state.canBrowse && hasProject && !isSettings && !needsSetup;
    const showCopy = canEdit && isSidebar && state.isVisible;
    const showSelect = isSidebar || !state.hasVisibleSidebar;
    const canShowRefresh = !isSidebar && !state.hasVisibleSidebar && showGallery;
    const showEditorTools = canEdit && !isSidebar && !isSettings;
    const showRequirement = needsSetup && !isCollapsed;
    const showInstall = showRequirement && !!generatorIssue;
    const showCheck = showInstall && !isSidebar && !state.hasVisibleSidebar;
    const showRetry = showCopy && !!loadError;
    const showOpen = isSettings;
    const showSetup = isTrusted && !hasProject;
    const showActions = canShowRefresh || showSetup || showEditorTools;
    const canDrop = canEdit && !isLocked && !tools.isBusy;
    const isRestricted = !isTrusted;
    const showNotice = !label;
    const title = label || 'No project selected';
    const projectAction = hasProject ? 'Switch Project' : 'Select Project';
    const path = state.configPath ?? title;
    const className = isSidebar ? styles.Sidebar : styles.Editor;
    const copyMode = file ? parseEditorConfig(file.contents).gallery?.copyOnClick ?? defaultCopyMode : defaultCopyMode;
    const copyHelp = hasDraft ? 'Save or reload your settings draft first.' : 'Saves to this project immediately.';
    const isWaiting = !file;
    const currentMode = file ? copyMode : '';
    const isLoadingFormat = isWaiting && !loadError;
    const loadingLabel = loadError ? 'Format unavailable' : '—';
    const isCopyDisabled = isLocked || !file;
    const options = copyModes.map(mode => { return <option key={mode} value={mode}>{copyModeLabels[mode]}</option>; });

    const notify = useCallback((isDirty: boolean) => { send({ type: 'draft', isDirty }); }, [send]);
    const select = () => { send({ type: 'select' }); };
    const refresh = () => { send({ type: 'refresh' }); };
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
        setLoadError('');
        setFile(undefined);
        host.loadConfig(abort.signal).then(result => {
            parseEditorConfig(result.contents);
            if (!abort.signal.aborted) {
                setFile(result);
            }
        }).catch(error => {
            if (!abort.signal.aborted) {
                setLoadError(error.message);
            }
        });
        return () => { abort.abort(); };
    }, [host, epoch, state.settingsRevision, showCopy, attempt]);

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
            setStatus('');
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
            setStatus(error instanceof Error ? error.message : String(error));
        }
    };
    const addTile = canEdit ? add : undefined;
    const isDragging = canDrop && tools.isDragging;
    // VS Code starts its own file drag on dragenter, before the first dragover.
    const handleFileDrag = (event: DragEvent<HTMLElement>) => {
        if (!canDrop || tools.uploads.length || !event.dataTransfer.types.includes('Files')) {
            return;
        }
        tools.handleDragOver(event);
        event.stopPropagation();
        event.dataTransfer.dropEffect = 'copy';
    };
    const handleDrop = canDrop ? tools.drop : undefined;

    return <main className={className} onDragEnter={handleFileDrag} onDragOver={handleFileDrag} onDrop={handleDrop} onDragLeave={tools.handleDragLeave}>
      <header>
        <div className={styles.Project}>
          <span title={path}>{title}</span>
          {showSelect && <button type="button" disabled={isLocked} onClick={select}>{projectAction}</button>}
        </div>
        {showCopy && <label className={styles.Copy}>Copy on click
          <select aria-describedby="copy-help" aria-busy={isLoadingFormat} value={currentMode} disabled={isCopyDisabled} onChange={changeCopy}>
            {isWaiting && <option value="" disabled aria-label={loadError || 'Loading copy format'}>{loadingLabel}</option>}
            {options}
          </select>
        </label>}
        {showCopy && <small id="copy-help">{copyHelp}</small>}
        {showRetry && <p role="alert">{loadError} <button type="button" onClick={retry}>Retry</button></p>}
        {showOpen && <button type="button" disabled={isLocked} onClick={open}>Open Full Gallery</button>}
        {showActions && <div className={styles.Actions}>
          {canShowRefresh && <button disabled={isLocked} onClick={refresh}>Refresh Icons</button>}
          {showEditorTools && <button disabled={isLocked} onClick={generate}>Generate Icons</button>}
          {showEditorTools && <button type="button" className={styles.Settings} disabled={isLocked} onClick={settings}
              aria-label="Project Settings" title="Project Settings">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
              <path d="M10 1h4l.5 2.5 2 .9 2.1-1.5 2.8 2.8-1.5 2.1.9 2 2.2.4v3.6l-2.2.4-.9 2 1.5 2.1-2.8 2.8-2.1-1.5-2 .9L14 23h-4l-.5-2.5-2-.9-2.1 1.5-2.8-2.8 1.5-2.1-.9-2-2.2-.4v-3.6l2.2-.4.9-2-1.5-2.1 2.8-2.8 2.1 1.5 2-.9Z"/>
              <circle cx="12" cy="12" r="3.5"/>
            </svg>
          </button>}
          {showSetup && <button disabled={isLocked} onClick={setup}>Set Up Project</button>}
        </div>}
      </header>
      {isDragging && <div className={styles.DropHint} role="status"><span>Drop SVGs to review</span></div>}
      {showRequirement && <p role="status">{generatorIssue ?? 'Checking the local Re Svg installation…'}</p>}
      {showInstall && <div className={styles.Actions}>
        <button className={styles.Install} type="button" disabled={isLocked} onClick={setup}>Install and Set Up</button>
        {showCheck && <button type="button" disabled={isLocked} onClick={refresh}>Check Again</button>}
      </div>}
      {isRestricted && <p>Restricted Mode · Project settings and edits are unavailable.</p>}
      {showNotice && <p role="status">{notice}</p>}
      {isCollapsed && <p role="status">Gallery open in the editor.</p>}
      {!needsSetup && status && <p role="status">{status}</p>}
      {isSettings && <ConfigEditor key={state.editorRevision} host={host} onDirtyChange={notify}/>}
      {showGallery && <ReadOnlyGallery key={epoch} host={host} initialQuery={query} onSearch={search} isCompact={isSidebar} onAdd={addTile} isAddDisabled={isLocked}/>}
      {canEdit && <UploadDialog uploads={tools.uploads} review={tools.review} isReviewed={tools.isReviewed} destination={tools.destination} warning={tools.warning} isBusy={tools.isBusy} error={tools.error}
          onRename={tools.handleRename} onRemove={tools.handleRemove} onCancel={tools.handleCancel} onReviewAgain={tools.reviewAgain} onConfirm={tools.confirm}/>}
    </main>;
};
