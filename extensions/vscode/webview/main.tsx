import { createRoot } from 'react-dom/client';

import { ProjectView } from './ProjectView/ProjectView';
import { createGalleryBridge } from './gallery-bridge';

import type { IViewState } from '../view-state';

import './theme.css';

declare const acquireVsCodeApi: () => { postMessage: (message: unknown) => void };

const api = acquireVsCodeApi();
const root = createRoot(document.getElementById('gallery')!);
let session: ReturnType<typeof connect> | undefined;

const connect = (projectId: number) => {
    const send = (message: object) => { api.postMessage({ ...message, projectId }); };
    return { projectId, send, bridge: createGalleryBridge(send) };
};

window.addEventListener('message', event => {
    if (event.data?.type !== 'state') {
        session?.bridge.receive(event.data);
        return;
    }

    const state: IViewState = event.data.state;
    if (session?.projectId !== state.projectId) {
        session = connect(state.projectId);
    }
    document.body.classList.toggle('ReSvgSidebar', state.isSidebar);
    root.render(<ProjectView key={state.projectId} state={state} bridge={session.bridge} send={session.send}/>);
});
api.postMessage({ type: 'ready' });
