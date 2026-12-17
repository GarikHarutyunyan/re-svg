import { createRoot } from 'react-dom/client';

import { browserGalleryHost as host } from './browser-host';
import { ConfigEditor } from './ConfigEditor/ConfigEditor';
import { GalleryApp } from './GalleryApp/GalleryApp';

import './gallery.module.css';

const isEditing = location.pathname === '/config';
const isGallery = !isEditing;

document.querySelector('nav a[href="' + location.pathname + '"]')?.setAttribute('aria-current', 'page');

createRoot(document.getElementById('gallery')!).render(<>
    {isEditing && <ConfigEditor host={host}/>}
    {isGallery && <GalleryApp host={host}/>}
</>);
