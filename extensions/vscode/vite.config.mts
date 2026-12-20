import { resolve } from 'node:path';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    plugins: [react()],
    build: {
        outDir: 'extensions/vscode/media', emptyOutDir: true,
        lib: { entry: resolve('extensions/vscode/webview/main.tsx'), formats: ['iife'], name: 'ReSvgPreview', fileName: () => { return 'gallery.js'; } },
        rolldownOptions: { output: { assetFileNames: 'gallery[extname]' } }
    }
});
