import { randomUUID } from 'node:crypto';
import { constants, copyFile, link, lstat, open, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

import { generationDefaults, resolveGenerationConfig } from '../../../src/config/generation-config';
import { parseProjectConfig } from '../../../src/config/project-config';
import { reviewUploads, validUploads } from '../../../src/gallery/server/upload-review';
import { fontPaths, getMappingWarning } from '../../../src/generator/font-state';
import { digest, readFileIfPresent } from '../../../src/generator/generated-assets';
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
    let entry;
    for (const part of local.split(sep)) {
        cursor = join(cursor, part);
        entry = await lstat(cursor).catch((error: NodeJS.ErrnoException) => {
            if (error.code !== 'ENOENT') {
                throw error;
            }
        });
        if (!entry) {
            return;
        }
        if (entry.isSymbolicLink()) {
            throw new Error('Project changes cannot follow links: ' + cursor);
        }
    }
    return entry;
};

// Without a local manifest, package managers can silently install into a parent app.
export const prepareManifest = async (target: ITarget, approved: Buffer | undefined) => {
    const path = join(dirname(target.path), 'package.json');
    await checkPath(target.root, path);
    const current = await readFileIfPresent(path);
    if (current?.toString() !== approved?.toString()) {
        throw new Error('Package manifest changed. Restart setup.');
    }
    target.check();
    if (!current) {
        await writeFile(path, '{\n  "private": true\n}\n', { flag: 'wx' });
    }
    target.check();
};

export const validateSettings = async ({ root, path }: ITarget, contents: string, canCreateInput = false) => {
    const config = parseProjectConfig(contents, path);
    if (!config.inputDir) {
        throw new Error('Choose an SVG input folder.');
    }
    const outputDir = config.outputDir ?? resolve(dirname(path), generationDefaults.outputDir);
    const settings = resolveGenerationConfig({ ...config, inputDir: config.inputDir, outputDir });
    // Setup creates the source folder after approval. Other operations need it to exist.
    for (const directory of [settings.inputDir, outputDir]) {
        const entry = await checkPath(root, directory);
        if (entry && !entry.isDirectory()) {
            throw new Error('A file already occupies the folder path ' + directory);
        }
        if (!entry && directory === settings.inputDir && !canCreateInput) {
            throw new Error('SVG input folder does not exist: ' + directory);
        }
    }
    const targets = Object.values(fontPaths(settings));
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

// Both publication and recovery must fail if another editor has created the destination.
const publishExclusive = async (source: string, path: string) => {
    try {
        await link(source, path);
    } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code !== 'ENOTSUP' && code !== 'EOPNOTSUPP' && code !== 'EPERM' && code !== 'ENOSYS') {
            throw error;
        }
        // Some removable drives and network shares do not support hard links.
        await copyFile(source, path, constants.COPYFILE_EXCL);
    }
};

const publishSettings = async (target: ITarget, contents: string, version: string) => {
    const path = target.path;
    const staged = join(dirname(path), '.re-svg-' + randomUUID() + '.tmp');
    const previous = staged + '.original';
    const handle = await open(staged, 'wx');
    try {
        try {
            await handle.writeFile(contents);
        } finally {
            await handle.close();
        }
        // Check again after staging. A normal rename would silently replace an intervening edit.
        await loadSettings(target, version);
        await rename(path, previous);
        try {
            // Verify the exact file we displaced. Exclusive linking also protects a new file
            // created by another editor between the move and publication.
            await loadSettings({ ...target, path: previous }, version);
            await publishExclusive(staged, path);
        } catch (error) {
            try {
                await publishExclusive(previous, path);
            } catch {
                throw new Error('Could not restore settings without overwriting another file. Original saved at ' + previous);
            }
            await unlink(previous);
            throw error;
        }
        await unlink(previous);
    } finally {
        await unlink(staged);
    }
};

export const saveSettings = async (target: ITarget, contents: string, version: string) => {
    if (typeof contents !== 'string' || Buffer.byteLength(contents) > 256 * 1024 || typeof version !== 'string') {
        throw new Error('Invalid configuration request.');
    }
    const settings = await validateSettings(target, contents);
    const warning = await getMappingWarning(settings);
    await loadSettings(target, version);
    await publishSettings(target, contents, version);
    return { path: target.path, contents, version: digest(contents), warning };
};

export const reviewBatch = async (target: ITarget, uploads: unknown) => {
    if (!validUploads(uploads)) {
        throw new Error('Choose up to 100 SVG files totaling 4 MB.');
    }
    const file = await loadSettings(target);
    const settings = await validateSettings(target, file.contents);
    const rows = await reviewUploads(settings, uploads);
    // Bind approval to the exact names, bytes and destination shown in this review.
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
                // A replacement can have identical contents. Roll back only our original file.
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
