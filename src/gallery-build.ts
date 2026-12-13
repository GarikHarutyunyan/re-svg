import { randomUUID } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { build } from 'esbuild';
import { readCodepoints } from './codepoints';
import { fontPaths, readGalleryState } from './font-state';
import type { IconFontConfig } from './index';
import type { GalleryOptions } from './project-config';

export interface GalleryConfig extends IconFontConfig {
  gallery?: GalleryOptions;
}

export interface GalleryBuild {
  revision: string;
  js: Uint8Array;
  css: Uint8Array | string;
}

async function present(path: string): Promise<boolean> {
  try { await access(path); return true; }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; return false; }
}

export async function buildGallery(config: GalleryConfig): Promise<GalleryBuild> {
  const paths = fontPaths(config);
  const name = config.name ?? 're-svg-icons';
  const state = await readGalleryState(paths.galleryPath) ?? {
    codepoints: Object.fromEntries(
      (config.assetTypes === undefined || config.assetTypes.includes('json') ? await readCodepoints(paths.manifest) : undefined) ?? []
    ),
    batches: {}
  };
  const project = createRequire(resolve('package.json'));
  function reactPath(dependency: string) {
    try { return dirname(project.resolve(`${dependency}/package.json`)); }
    catch {
      try { return dirname(require.resolve(`${dependency}/package.json`)); }
      catch { throw new Error('Install react and react-dom to run the icon gallery.'); }
    }
  }
  const cssPath = resolve(config.outputDir, `${name}.css`);
  const hasCss = await present(cssPath);
  const component = hasCss && config.reactComponent && await present(config.reactComponent) ? config.reactComponent : undefined;
  const componentName = config.reactComponentName ?? 'Icon';
  const props = JSON.stringify({ font: name, state, componentName, copyMode: config.gallery?.copyOnClick ?? 'name' });
  const file = (path: string) => JSON.stringify(path.split('\\').join('/'));
  const fontFiles: string[] = [];
  for (const format of ['woff2', 'woff', 'ttf', 'eot', 'svg']) {
    const filename = `${name}.${format}`;
    if (await present(join(config.outputDir, filename))) fontFiles.push(filename);
  }
  const fallbackCss = fontFiles.length ? `@font-face { font-family: ${JSON.stringify(name)}; src: ${fontFiles.map(filename =>
    `url(${JSON.stringify(`./${filename}`)})`).join(',')}; }` : '';
  const bundle = await build({
    stdin: { contents: [
      `import { mountGallery } from ${file(join(__dirname, 'gallery-client.js'))};`,
      component ? `import * as project from ${file(component)};` : '',
      hasCss ? `import ${file(cssPath)};` : 'import "re-svg-gallery-font";',
      `mountGallery({ ...${props}${component ? `, ProjectIcon: project[${JSON.stringify(componentName)}], projectIconNames: project["IconName"]` : ''} });`
    ].join('\n'), resolveDir: process.cwd() },
    bundle: true,
    write: false,
    format: 'esm',
    outfile: 'gallery.js',
    target: 'es2020',
    jsx: 'automatic',
    minify: true,
    logLevel: 'silent',
    define: { 'process.env.NODE_ENV': '"production"' },
    alias: { react: reactPath('react'), 'react-dom': reactPath('react-dom'), 're-svg-pack/react': join(__dirname, 'react.js') },
    loader: { '.woff2': 'dataurl', '.woff': 'dataurl', '.ttf': 'dataurl', '.eot': 'dataurl', '.svg': 'dataurl' },
    plugins: [{ name: 'gallery-fonts', setup(plugin) {
      plugin.onResolve({ filter: /^re-svg-gallery-font$/ }, () => ({ path: 'font', namespace: 'gallery' }));
      plugin.onLoad({ filter: /^font$/, namespace: 'gallery' }, () => ({
        contents: fallbackCss, loader: 'css', resolveDir: resolve(config.outputDir)
      }));
      plugin.onLoad({ filter: /\.css$/ }, async args => {
        if (args.path !== cssPath) return;
        const css = await readFile(args.path, 'utf8');
        const contents = css.replace(/url\(\s*(['"]?)(.*?)\1\s*\)/g, (match, _quote, url: string) => {
          const filename = basename(url.split(/[?#]/, 1)[0].replace(/\\/g, '/'));
          return fontFiles.includes(filename) ? `url(${JSON.stringify(`./${filename}`)})` : match;
        });
        return { contents, loader: 'css', resolveDir: dirname(args.path) };
      });
    }}]
  });
  const js = bundle.outputFiles.find(output => output.path.endsWith('.js'))?.contents;
  if (!js) throw new Error('Could not build the browser gallery.');
  return { revision: randomUUID(), js, css: bundle.outputFiles.find(output => output.path.endsWith('.css'))?.contents ?? '' };
}
