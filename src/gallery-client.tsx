import { createRoot } from 'react-dom/client';
import { ConfigEditor } from './gallery/ConfigEditor';
import { GalleryApp, type GalleryProps } from './gallery/GalleryApp';

export const mountGallery = (props: GalleryProps): void => {
  const mount = document.getElementById('gallery') as HTMLElement & { unmountGallery?: () => void };
  mount.unmountGallery?.();
  const root = createRoot(mount);
  mount.unmountGallery = () => root.unmount();
  root.render(window.location.pathname === '/config' ? <ConfigEditor /> : <GalleryApp {...props} />);
};
