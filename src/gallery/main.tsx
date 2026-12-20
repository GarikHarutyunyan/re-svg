import { createRoot } from 'react-dom/client';

import { GalleryPage } from './GalleryPage/GalleryPage';

import './gallery.module.css';

createRoot(document.getElementById('gallery')!).render(<GalleryPage/>);
