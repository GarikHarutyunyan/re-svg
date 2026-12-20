import { createRoot } from 'react-dom/client';

import { ReadOnlyGallery } from '../../../src/gallery/ReadOnlyGallery/ReadOnlyGallery';
import { createGalleryBridge } from './gallery-bridge';

import './theme.css';

declare const acquireVsCodeApi: () => { postMessage: (message: unknown) => void };

const api = acquireVsCodeApi();
const bridge = createGalleryBridge(message => { api.postMessage(message); });
window.addEventListener('message', event => { bridge.receive(event.data); });
createRoot(document.getElementById('gallery')!).render(<ReadOnlyGallery host={bridge.host}/>);
