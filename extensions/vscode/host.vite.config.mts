import { builtinModules } from 'node:module';
import { resolve } from 'node:path';

import { defineConfig } from 'vite';

export default defineConfig({
    ssr: { noExternal: ['sax', 'slugify'] },
    build: {
        ssr: resolve('extensions/vscode/src/extension.ts'),
        outDir: 'extensions/vscode/dist', emptyOutDir: true,
        rolldownOptions: {
            external: ['vscode', ...builtinModules, ...builtinModules.map(name => { return 'node:' + name; })],
            output: { format: 'cjs', entryFileNames: 'extension.cjs' }
        }
    }
});
