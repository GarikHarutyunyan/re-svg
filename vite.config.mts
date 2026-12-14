import { resolve } from 'node:path';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const host = '127.0.0.1';
const port = 5173;
const devOrigin = 'http://' + host + ':' + port;

export default defineConfig(({ command }) => {
  const target = process.env.RE_SVG_GALLERY_BACKEND?.replace(/\/$/, '');

  if (command === 'serve' && (!target || !/^http:\/\/127\.0\.0\.1:\d+$/.test(target))) {
    throw new Error('Set RE_SVG_GALLERY_BACKEND to the loopback URL printed by icon-gen dev.');
  }

  return {
    root: 'src/gallery',
    plugins: [react()],
    define: command === 'build' ? { 'process.env.NODE_ENV': JSON.stringify('production') } : undefined,
    server: {
      host,
      port,
      strictPort: true,
      proxy: target ? {
        '/api': {
          target,
          changeOrigin: true,
          configure(proxy) {
            proxy.on('proxyReq', (outgoing, incoming) => {
              if (incoming.headers.host === host + ':' + port && incoming.headers.origin === devOrigin) {
                outgoing.setHeader('Origin', target);
              }
            });
          }
        }
      } : undefined
    },
    build: {
      outDir: resolve('lib/gallery-assets'),
      emptyOutDir: true,
      target: 'es2020',
      lib: {
        entry: resolve('src/gallery-client.tsx'),
        formats: ['es'],
        fileName: () => { return 'app.js'; },
        cssFileName: 'app'
      }
    }
  };
});
