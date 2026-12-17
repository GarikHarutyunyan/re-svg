import { createRoot } from 'react-dom/client';

import { browserGalleryHost as host } from './browser-host';
import { ConfigEditor } from './ConfigEditor/ConfigEditor';
import { GalleryApp } from './GalleryApp/GalleryApp';

import './gallery.module.css';

const editing = location.pathname === '/config';
document.querySelector('nav a[href="' + location.pathname + '"]')?.setAttribute('aria-current', 'page');

createRoot(document.getElementById('gallery')!).render(<>
    {editing && <ConfigEditor host={host}/>}
    {!editing && <GalleryApp host={host}/>}
</>);
