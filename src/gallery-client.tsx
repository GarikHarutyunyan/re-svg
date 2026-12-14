import { browserGalleryHost } from './gallery/browser-host';

import type { IGalleryHost } from './gallery/gallery-host';

import './gallery/gallery.module.css';

import { createRoot } from 'react-dom/client';

import { ConfigEditor } from './gallery/ConfigEditor/ConfigEditor';
import { GalleryApp } from './gallery/GalleryApp/GalleryApp';

import type { IGalleryData } from './gallery/GalleryApp/GalleryApp.types';

export const mountGallery = (props: IGalleryData, host: IGalleryHost = browserGalleryHost, section: 'gallery' | 'config' = window.location.pathname === '/config' ? 'config' : 'gallery'): void => {
    const mount = document.getElementById('gallery') as HTMLElement & {
        unmountGallery?: () => void;
    };
    mount.unmountGallery?.();
    const root = createRoot(mount);
    mount.unmountGallery = () => { return root.unmount(); };
    root.render(<>
    {section === 'config' && <ConfigEditor host={host}/>}
    {section === 'gallery' && <GalleryApp {...props} host={host}/>}
  </>);
};
