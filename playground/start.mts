import { createServer } from 'vite';

async function start() {
    const args = process.argv.slice(2);
    const isHeadless = args[0] === '--headless';
    const isPrepare = args[0] === '--prepare';
    if (args.length > 1 || (args.length === 1 && !isHeadless && !isPrepare)) {
        throw new Error('Usage: npm start [-- --headless]');
    }

    // Load the Node side from TypeScript without opening another Vite listener.
    const backend = await createServer({
        configFile: false,
        server: { middlewareMode: true, hmr: false, ws: false, watch: null },
        optimizeDeps: { noDiscovery: true }
    });
    const { prepareSample } = await backend.ssrLoadModule('/playground/prepare.ts');
    const configPath = await prepareSample(backend.config.root + '/playground', isPrepare);
    if (isPrepare) {
        await backend.close();
        return;
    }

    const { startGallery } = await backend.ssrLoadModule('/src/gallery/server/gallery-server.ts');
    process.env.RE_SVG_GALLERY_BACKEND = await startGallery(configPath);
    const vite = await createServer();
    await vite.listen();
    const url = vite.resolvedUrls?.local[0];
    if (!url) {
        throw new Error('Vite did not provide a local playground URL.');
    }

    const response = await fetch(new URL('/api/gallery', url), { signal: AbortSignal.timeout(10000) });
    if (!response.ok || !(await response.json()).state?.codepoints) {
        throw new Error('The playground could not load the gallery through Vite.');
    }

    console.log(`Re Svg gallery: ${url}`);
    if (!isHeadless) {
        vite.openBrowser();
    }
}

start().catch(error => {
    console.error('Playground startup failed:', error instanceof Error ? error.message : error);
    // A listener may already be running if the other server failed to start.
    process.exit(1);
});
