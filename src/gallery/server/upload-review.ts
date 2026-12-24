import { readdir } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';

import { svgProblem } from '../../generator/svg-diagnostics';
import { iconId } from '../../generator/icon-id';
import { reactIconName } from '../../react/react-files';

import type { IIconFontConfig } from '../../index';

export function validUploads(input: unknown): input is IUpload[] {
    return Array.isArray(input) && input.length > 0 && input.length <= 100 &&
        input.every(item => {
            return typeof item?.original === 'string' && item.original.length <= 255 &&
                typeof item.name === 'string' && item.name.length <= 255 && typeof item.svg === 'string';
        }) && input.reduce((size, item) => { return size + Buffer.byteLength(item.svg); }, 0) <= 4 * 1024 * 1024;
}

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

export async function svgIds(root: string, folder = root): Promise<string[]> {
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

export function validateUploads(config: IIconFontConfig, uploads: IUpload[], existing: string[]) {
    const taken = new Set(existing.map(id => { return id.toLowerCase(); }));
    const takenReactNames = new Set(config.reactComponent ? existing.map(reactIconName) : []);
    const rows = uploads.map(upload => {
        const stem = upload.name.trim().replace(/\.svg$/i, '');
        const filename = `${stem}.svg`;
        const id = iconId({ relativeFilePath: filename });
        const row: IUploadReview = { filename, id };

        const problem = /\.svg$/i.test(upload.original)
            ? svgProblem(upload.svg, 'upload')
            : 'Choose a file with the .svg extension.';

        if (problem) {
            row.error = problem;
        } else if (!stem || stem.startsWith('.') || /[<>:"/\\|?*\x00-\x1f]/.test(stem) ||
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
