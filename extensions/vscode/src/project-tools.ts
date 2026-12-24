import { lstat, open, readFile, unlink } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

import { generationDefaults, resolveGenerationConfig } from '../../../src/config/generation-config';
import { parseProjectConfig } from '../../../src/config/project-config';
import { replaceFile } from '../../../src/filesystem/atomic-file';
import { reviewUploads, validUploads } from '../../../src/gallery/server/upload-review';
import { fontPaths, getMappingWarning } from '../../../src/generator/font-state';
import { digest } from '../../../src/generator/generated-assets';
import { resolveReactPaths } from '../../../src/react/react-files';

export interface ITarget {
    root: string;
    path: string;
    check(): void;
}

// Check each existing segment, including dangling links and parents of new files.
export const checkPath = async (root: string, path: string) => {
    const local = relative(root, path);
    if (isAbsolute(local) || local === '..' || local.startsWith('..' + sep)) {
        throw new Error('Choose a path inside the selected workspace.');
    }

    let cursor = root;
    for (const part of local.split(sep)) {
        cursor = join(cursor, part);
        const entry = await lstat(cursor).catch((error: NodeJS.ErrnoException) => {
            if (error.code !== 'ENOENT') {
                throw error;
            }
        });
        if (!entry) {
            break;
        }
        if (entry.isSymbolicLink()) {
            throw new Error('Project changes cannot follow links: ' + cursor);
        }
    }
};

export const validateSettings = async ({ root, path }: ITarget, contents: string) => {
    const config = parseProjectConfig(contents, path);
    if (!config.inputDir) {
        throw new Error('Choose an SVG input folder.');
    }
    const outputDir = config.outputDir ?? resolve(dirname(path), generationDefaults.outputDir);
    const settings = resolveGenerationConfig({ ...config, inputDir: config.inputDir, outputDir });
    const targets = [settings.inputDir, outputDir, ...Object.values(fontPaths(settings))];
    if (settings.reactComponent) {
        const react = resolveReactPaths(settings.reactComponent, outputDir, settings.name, settings.reactComponentName);
        targets.push(settings.reactComponent, react.dataPath);
    }
    for (const file of targets) {
        await checkPath(root, file);
    }
    return settings;
};

export const loadSettings = async (target: ITarget, version?: string) => {
    const { root, path } = target;
    await checkPath(root, path);
    const contents = await readFile(path, 'utf8');
    const current = digest(contents);
    if (version !== undefined && version !== current) {
        throw new Error('Settings changed on disk. Reload and review your changes.');
    }
    target.check();
    return { path, contents, version: current };
};

export const saveSettings = async (target: ITarget, contents: string, version: string) => {
    if (typeof contents !== 'string' || Buffer.byteLength(contents) > 256 * 1024 || typeof version !== 'string') {
        throw new Error('Invalid configuration request.');
    }
    const settings = await validateSettings(target, contents);
    const warning = await getMappingWarning(settings);
    await loadSettings(target, version);
    await replaceFile(target.path, contents);
    return { path: target.path, contents, version: digest(contents), warning };
};

export const reviewBatch = async (target: ITarget, uploads: unknown) => {
    if (!validUploads(uploads)) {
        throw new Error('Choose up to 100 SVG files totaling 4 MB.');
    }
    const file = await loadSettings(target);
    const settings = await validateSettings(target, file.contents);
    const rows = await reviewUploads(settings, uploads);
    const version = digest(JSON.stringify([file.version, settings.inputDir, uploads]));
    return { version, rows, warning: 'Destination: ' + settings.inputDir };
};

export const importBatch = async (target: ITarget, uploads: unknown, version: string, generate: (version: string) => Promise<void>) => {
    if (!validUploads(uploads)) {
        throw new Error('Invalid SVG batch.');
    }
    const file = await loadSettings(target);
    const review = await reviewBatch(target, uploads);
    if (review.version !== version || review.rows.some(row => { return row.error; })) {
        throw new Error('The batch or destination changed. Review the files again.');
    }

    const settings = await validateSettings(target, file.contents);
    const added: Array<{ path: string; svg: string; ino: bigint; dev: bigint }> = [];
    try {
        for (const [index, row] of review.rows.entries()) {
            const path = join(settings.inputDir, row.filename);
            await checkPath(target.root, path);
            await loadSettings(target, file.version);
            const { svg } = uploads[index];
            const handle = await open(path, 'wx');
            try {
                const { ino, dev } = await handle.stat({ bigint: true });
                added.push({ path, svg, ino, dev });
                await handle.writeFile(svg);
            } finally {
                await handle.close();
            }
        }
        await generate(file.version);
    } catch (error) {
        const remaining: string[] = [];
        for (const item of added) {
            try {
                await checkPath(target.root, item.path);
                const stat = await lstat(item.path, { bigint: true });
                if (item.ino === stat.ino && item.dev === stat.dev && await readFile(item.path, 'utf8') === item.svg) {
                    await unlink(item.path);
                } else {
                    remaining.push(item.path);
                }
            } catch (reason) {
                if ((reason as NodeJS.ErrnoException).code !== 'ENOENT') {
                    remaining.push(item.path);
                }
            }
        }
        if (remaining.length) {
            throw new Error(String(error) + ' Preserved: ' + remaining.join(', '));
        }
        throw error;
    }
    return { imported: true };
};
