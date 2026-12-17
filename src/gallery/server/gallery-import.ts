import { cp, lstat, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, extname, join, relative, resolve } from 'node:path';

import { parser } from 'sax';

import { planGeneration, withGenerationLocks } from '../../generator/generation';
import { iconId } from '../../generator/icon-id';
import { publishFiles } from '../../filesystem/publish-files';
import { reactIconName } from '../../react/react-files';

import type { IIconFontConfig } from '../../index';
import type { ResolvedGenerationConfig } from '../../config/generation-config';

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
    return validateUploads(config, uploads, await svgIds(config.inputDir));
}

function validateUploads(config: IIconFontConfig, uploads: IUpload[], existing: string[]) {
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

export async function importUploads<T>(config: ResolvedGenerationConfig, uploads: IUpload[], refresh: () => Promise<T>, isCurrent: () => Promise<boolean>): Promise<undefined | {
    rows: IUploadReview[];
    result?: T;
}> {
    return withGenerationLocks(config, async () => {
        const existing = await svgIds(config.inputDir);
        const rows = validateUploads(config, uploads, existing);

        if (!rows.length || rows.some(row => { return row.error; })) {
            return { rows };
        }

        const temp = await mkdtemp(join(tmpdir(), 're-svg-gallery-import-'));
        const inputDir = join(temp, 'input');
        const sources = rows.map((row, index) => {
            return { path: join(config.inputDir, row.filename), after: uploads[index].svg };
        });

        try {
            await cp(config.inputDir, inputDir, {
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

            for (const source of sources) {
                await writeFile(join(inputDir, basename(source.path)), source.after, { flag: 'wx' });
            }

            const changes = await planGeneration({ ...config, inputDir }, existing);
            if (!(await isCurrent())) {
                return undefined;
            }

            return { rows, result: await publishFiles([...sources, ...changes], refresh) };
        } finally {
            await rm(temp, { recursive: true, force: true });
        }
    });
}
