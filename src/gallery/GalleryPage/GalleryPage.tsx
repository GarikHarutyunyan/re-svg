import { useEffect, useMemo, useState, type MouseEvent } from 'react';

import { browserGalleryHost } from '../browser-host';
import { ConfigEditor } from '../ConfigEditor/ConfigEditor';
import { GalleryApp } from '../GalleryApp/GalleryApp';

import type { IGalleryHost } from '../gallery-host';

import styles from './GalleryPage.module.css';

export const GalleryPage = () => {
    const [path, setPath] = useState(location.pathname);
    const [revision, setRevision] = useState(0);
    const isEditing = path === '/config';

    useEffect(() => {
        const handleHistory = () => { setPath(location.pathname); };
        window.addEventListener('popstate', handleHistory);

        return () => { window.removeEventListener('popstate', handleHistory); };
    }, []);

    const handleNavigate = (event: MouseEvent<HTMLAnchorElement>) => {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
            return;
        }

        event.preventDefault();
        const next = event.currentTarget.pathname;
        if (next !== path) {
            history.pushState(null, '', next);
            setPath(next);
        }
    };

    const configHost = useMemo<IGalleryHost>(() => ({
        ...browserGalleryHost,
        saveConfig: async (contents, version) => {
            const file = await browserGalleryHost.saveConfig(contents, version);
            setRevision(current => { return current + 1; });

            return file;
        }
    }), []);

    return (<>
      <nav className={styles.Navigation} aria-label="Gallery sections">
        <a href="/" aria-current={isEditing ? undefined : 'page'} onClick={handleNavigate}>Gallery</a>
        <a href="/config" aria-current={isEditing ? 'page' : undefined} onClick={handleNavigate}>Config</a>
      </nav>
      <div hidden={!isEditing}><ConfigEditor host={configHost}/></div>
      <div hidden={isEditing}><GalleryApp key={revision} host={browserGalleryHost}/></div>
    </>);
};
