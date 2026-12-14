import { assertSvgOutputSafe } from './svg-output';
import { cp, lstat, mkdir, mkdtemp, open, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';

import { parser } from 'sax';

import { replaceFile } from './atomic-file';
import { withCodepointLock } from './codepoints';
import { fontPaths, readGalleryState } from './font-state';
import { iconId } from './icon-id';
import { generateIconFont, type IIconFontConfig } from './index';
import { createReactFiles, reactIconName } from './react-files';
import { readAssetInventory, readRecordedAsset } from './generated-assets';

export interface IUpload {
    original: string;
    name: string;
    svg: string;
}
export interface IUploadReview {
    filename: string;
    id: string;
    error?: string;
}

function validSvg(svg: string): boolean {
    let valid = true;
    let root: string | undefined;
    const xml = parser(true, { xmlns: true });
    xml.onerror = () => { valid = false; };
    xml.ondoctype = () => { valid = false; };
    xml.onopentag = tag => {
        if (!('local' in tag)) {
            valid = false;
            return;
        }

        root ??= tag.local;

        if (tag.local === 'svg' && tag.uri && tag.uri !== 'http://www.w3.org/2000/svg') {
            valid = false;
        }
    };
    try {
        xml.write(svg).close();
    }
    catch {
        return false;
    }
    return valid && root === 'svg';
}

async function svgIds(root: string, folder = root): Promise<string[]> {
    const ids: string[] = [];
    for (const entry of await readdir(folder, { withFileTypes: true })) {
        if (entry.name.startsWith('.')) {
            continue;
        }

        const path = join(folder, entry.name);

        if (entry.isDirectory()) {
            ids.push(...await svgIds(root, path));
        }
        else if (extname(entry.name).toLowerCase() === '.svg') {
            ids.push(iconId({ relativeFilePath: relative(root, path) }));
        }
    }
    return ids;
}

export async function reviewUploads(config: IIconFontConfig, uploads: IUpload[]): Promise<IUploadReview[]> {
    const existing = await svgIds(config.inputDir);
    const taken = new Set(existing.map(id => { return id.toLowerCase(); }));
    const takenReactNames = new Set(config.reactComponent ? existing.map(reactIconName) : []);
    const rows = uploads.map(upload => {
        const stem = upload.name.trim().replace(/\.svg$/i, '');
        const filename = `${stem}.svg`;
        const id = iconId({ relativeFilePath: filename });
        const row: IUploadReview = { filename, id };

        if (!/\.svg$/i.test(upload.original) || !validSvg(upload.svg)) {
            row.error = 'Choose a valid SVG file.';
        }
        else if (!stem || stem.startsWith('.') || /[<>:"/\\|?*\x00-\x1f]/.test(stem) ||
            /[. ]$/.test(stem) || /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(stem) ||
            Buffer.byteLength(filename) > 200 || !id || id in Object.prototype) {
            row.error = 'Enter a valid filename inside the SVG input folder.';
        }
        else if (taken.has(id.toLowerCase()) || takenReactNames.has(reactIconName(id))) {
            row.error = 'An icon with this name already exists.';
        }

        return row;
    });
    const counts = new Map<string, number>();
    const reactCounts = new Map<string, number>();
    for (const { id, error } of rows) {
        if (error) {
            continue;
        }

        const key = id.toLowerCase();
        counts.set(key, (counts.get(key) ?? 0) + 1);

        if (config.reactComponent) {
            const reactName = reactIconName(id);
            reactCounts.set(reactName, (reactCounts.get(reactName) ?? 0) + 1);
        }
    }
    for (const row of rows) {
        if (!row.error && ((counts.get(row.id.toLowerCase()) ?? 0) > 1 || (reactCounts.get(reactIconName(row.id)) ?? 0) > 1)) {
            row.error = 'Two files in this batch have the same icon name.';
        }
    }
    return rows;
}

async function readIfPresent(path: string): Promise<Buffer | undefined> {
    try {
        return await readFile(path);
    }
    catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
            throw error;
        }
    }
}

async function publishFile(path: string, contents: Buffer, rollback: Array<() => Promise<void>>) {
    const entry = await lstat(path).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') {
            throw error;
        }

        return undefined;
    });
    const destination = entry?.isSymbolicLink() ? await realpath(path) : path;
    const previous = await readIfPresent(destination);

    if (previous?.equals(contents)) {
        return;
    }

    await mkdir(dirname(destination), { recursive: true });
    await replaceFile(destination, contents);
    rollback.push(async () => {
        if (previous !== undefined) {
            await replaceFile(destination, previous);
        }
        else {
            await rm(destination, { force: true });
        }
    });
}

async function copyNewFile(path: string, content: string, rollback: Array<() => Promise<void>>) {
    await mkdir(dirname(path), { recursive: true });
    const file = await open(path, 'wx');
    rollback.push(() => { return rm(path, { force: true }); });
    try {
        await file.writeFile(content);
    }
    finally {
        await file.close();
    }
}

export async function importUploads<T>(config: IIconFontConfig, uploads: IUpload[], refresh: () => Promise<T>): Promise<{
    rows: IUploadReview[];
    result?: T;
}> {
    await assertSvgOutputSafe(config.inputDir, config.outputDir, config.fontTypes ?? ['woff2', 'woff', 'ttf', 'eot']);

    const paths = fontPaths(config);
    return withCodepointLock(paths.inventoryPath, () => {
        return withCodepointLock(paths.codepointsFile, async () => {
            const rows = await reviewUploads(config, uploads);

            if (!rows.length || rows.some(row => { return row.error; })) {
                return { rows };
            }

            const temp = await mkdtemp(join(tmpdir(), 're-svg-gallery-import-'));
            const rollback: Array<() => Promise<void>> = [];
            try {
                const stage: IIconFontConfig = {
                    ...config,
                    inputDir: join(temp, 'input'),
                    outputDir: join(temp, 'output'),
                    codepointsFile: undefined,
                    reactComponent: config.reactComponent && join(temp, basename(config.reactComponent))
                };
                await cp(config.inputDir, stage.inputDir, {
                    recursive: true,
                    filter: async (source) => {
                        if (resolve(source) === resolve(config.inputDir)) {
                            return true;
                        }

                        if (basename(source).startsWith('.')) {
                            return false;
                        }

                        const entry = await lstat(source);
                        return entry.isDirectory() || extname(source).toLowerCase() === '.svg';
                    }
                });
                const staged = fontPaths(stage);
                await mkdir(staged.stateDir, { recursive: true });
                const stateFiles = [
                    [paths.codepointsFile, staged.codepointsFile],
                    [paths.inventoryPath, staged.inventoryPath],
                    [paths.galleryPath, staged.galleryPath]
                ];
                for (const [live, destination] of stateFiles) {
                    const bytes = await readIfPresent(live);

                    if (bytes !== undefined) {
                        await writeFile(destination, bytes);
                    }
                }

                if (!(await readIfPresent(staged.codepointsFile))) {
                    const manifest = config.assetTypes === undefined || config.assetTypes.includes('json')
                        ? await readIfPresent(paths.manifest)
                        : await readRecordedAsset(paths.manifest, (await readAssetInventory(paths.inventoryPath)).get('json'));

                    if (manifest !== undefined) {
                        await writeFile(staged.manifest, manifest);
                    }
                }

                for (const [index, row] of rows.entries()) {
                    await writeFile(join(stage.inputDir, row.filename), uploads[index].svg, { flag: 'wx' });
                }

                if (!(await readGalleryState(staged.galleryPath))) {
                    const baseline = { codepoints: {}, batches: Object.fromEntries((await svgIds(config.inputDir)).map(id => { return [id, 0]; })) };
                    await writeFile(staged.galleryPath, JSON.stringify(baseline));
                }

                await generateIconFont(stage);
                for (const [index, row] of rows.entries()) {
                    await copyNewFile(join(config.inputDir, row.filename), uploads[index].svg, rollback);
                }
                for (const [live, stagedPath] of stateFiles) {
                    const bytes = await readIfPresent(stagedPath);

                    if (bytes !== undefined) {
                        await publishFile(live, bytes, rollback);
                    }
                }
                const inventory = await readAssetInventory(staged.inventoryPath);
                const name = config.name ?? 're-svg-icons';
                for (const extension of inventory.keys()) {
                    if (!/^(?:woff2?|ttf|eot|svg|css|scss|sass|json|html|ts|icon-data\.(?:ts|js))$/.test(extension)) {
                        continue;
                    }

                    const filename = `${name}.${extension}`;
                    const bytes = await readIfPresent(join(stage.outputDir, filename));

                    if (bytes !== undefined) {
                        await publishFile(join(config.outputDir, filename), bytes, rollback);
                    }
                }

                if (config.reactComponent && !(await readIfPresent(config.reactComponent))) {
                    const state = await readGalleryState(staged.galleryPath);

                    if (!state) {
                        throw new Error('The generator did not save the icon set.');
                    }

                    const wrapper = createReactFiles(config.reactComponent, config.outputDir, name, state.codepoints, config.reactComponentName ?? 'Icon');
                    await copyNewFile(config.reactComponent, wrapper.component, rollback);
                }

                return { rows, result: await refresh() };
            }
            catch (error) {
                const failures: unknown[] = [];
                for (const undo of rollback.reverse()) {
                    try {
                        await undo();
                    }
                    catch (failure) {
                        failures.push(failure);
                    }
                }

                if (failures.length) {
                    throw new Error(`Import failed and some files could not be restored: ${[error, ...failures].join('; ')}`);
                }

                throw error;
            }
            finally {
                await rm(temp, { recursive: true, force: true });
            }
        });
    }, 'Generated assets');
}
