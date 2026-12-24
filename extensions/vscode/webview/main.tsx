import { createRoot } from 'react-dom/client';

import { ReadOnlyGallery } from '../../../src/gallery/ReadOnlyGallery/ReadOnlyGallery';
import { createGalleryBridge } from './gallery-bridge';

import type { IViewState } from '../view-state';

import './theme.css';

declare const acquireVsCodeApi: () => { postMessage: (message: unknown) => void };

const api = acquireVsCodeApi();
const root = createRoot(document.getElementById('gallery')!);
let bridge: ReturnType<typeof createGalleryBridge> | undefined;
let mounted: number | undefined;

const render = (state: IViewState) => {
    const { projectId, isSidebar, isCollapsed, isVisible, query, label, notice } = state;
    const canBrowse = state.canBrowse && !!label;
    const send = (message: object) => { api.postMessage({ ...message, projectId }); };
    const select = () => { send({ type: 'select' }); };
    const open = () => { send({ type: 'open' }); };
    const search = (value: string) => { send({ type: 'query', query: value }); };

    if (!canBrowse) {
        bridge = undefined;
        mounted = undefined;
    } else if (mounted !== projectId) {
        mounted = projectId;
        bridge = createGalleryBridge(send);
    }

    if (!isVisible) {
        root.render(null);
        return;
    }

    const project = label ?? 'No project selected';
    const canOpen = isSidebar && !!label;
    const openLabel = isCollapsed ? 'Show Full Gallery' : 'Open Full Gallery';
    const hasNotice = !label;
    const className = isSidebar ? 'Sidebar' : 'Editor';
    document.body.classList.toggle('ReSvgSidebar', isSidebar);
    root.render(<main className={className}>
      <header>
        <div className="Project">
          <span title={project}>{project}</span>
          <button type="button" onClick={select}>Select Project</button>
        </div>
        {canOpen && <button className="Open" type="button" onClick={open}>{openLabel}</button>}
      </header>
      {hasNotice && <p role="status">{notice}</p>}
      {isCollapsed && <p role="status">Gallery open in the editor.</p>}
      {bridge && <ReadOnlyGallery key={projectId} host={bridge.host} initialQuery={query} onSearch={search} isCompact={isSidebar}/>}
    </main>);
};

window.addEventListener('message', event => {
    if (event.data?.type === 'state') {
        render(event.data.state);
    } else {
        bridge?.receive(event.data);
    }
});
api.postMessage({ type: 'ready' });
