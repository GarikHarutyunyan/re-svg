import { createRoot } from 'react-dom/client';
import { GalleryApp, type GalleryProps } from './gallery/GalleryApp';

export function mountGallery(props: GalleryProps): void {
  const mount = document.getElementById('gallery') as HTMLElement & { unmountGallery?: () => void };
  mount.unmountGallery?.();
  const root = createRoot(mount);
  mount.unmountGallery = () => root.unmount();
  root.render(<GalleryApp {...props} />);
}
