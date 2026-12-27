import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync } from 'node:fs';
import { constants, copyFile, link, lstat, open, readFile, rename, rm, unlink, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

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

const generationSettings = (path: string, contents: string) => {
    const config = parseProjectConfig(contents, path);
    if (!config.inputDir) {
        throw new Error('Choose an SVG input folder.');
    }
    const outputDir = config.outputDir ?? resolve(dirname(path), generationDefaults.outputDir);

    return resolveGenerationConfig({ ...config, inputDir: config.inputDir, outputDir });
};

export const validateSettings = async ({ root, path }: ITarget, contents: string, canCreateInput = false) => {
    const settings = generationSettings(path, contents);
    const { outputDir } = settings;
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
        throw new Error('Settings changed on disk. Review the latest settings before trying again.');
    }
    target.check();
    return { path, contents, version: current };
};

// Recovery must never overwrite a file another editor has saved at the original path.
const restoreExclusive = async (source: string, path: string) => {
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
    const handle = await open(staged, 'wx');
    try {
        try {
            await handle.writeFile(contents);
        } finally {
            await handle.close();
        }
        // Keep the live config in place even if the host exits mid-save. Do the last
        // version check and same-folder rename without yielding to another host event.
        await checkPath(target.root, path);
        target.check();
        if (digest(readFileSync(path)) !== version) {
            throw new Error('Settings changed on disk. Review the latest settings before trying again.');
        }
        renameSync(staged, path);
    } catch (error) {
        await rm(staged, { force: true });
        throw error;
    }
};

export const saveSettings = async (target: ITarget, contents: string, version: string) => {
    if (typeof contents !== 'string' || Buffer.byteLength(contents) > 256 * 1024 || typeof version !== 'string') {
        throw new Error('Invalid configuration request.');
    }
    const settings = await validateSettings(target, contents);
    const warning = await getMappingWarning(settings);
    const previous = await loadSettings(target, version);
    let generationChanged = true;
    try {
        generationChanged = !isDeepStrictEqual(generationSettings(target.path, previous.contents), settings);
    } catch {
        // Saving a repaired config must still work when its old generation settings were invalid.
    }
    await publishSettings(target, contents, version);

    return { path: target.path, contents, version: digest(contents), warning, generationChanged };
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
    return { version, rows, destination: settings.inputDir };
};

interface IAddition {
    path: string;
    svg: string;
    ino: bigint;
    dev: bigint;
}

const rollbackAddition = async (root: string, item: IAddition) => {
    const recovery = join(dirname(item.path), '.re-svg-' + randomUUID() + '.recovery');
    try {
        const entry = await checkPath(root, item.path);
        if (!entry) {
            return;
        }
        if (!entry.isFile()) {
            return item.path;
        }
        // Claim the candidate before checking it. A later save at the public path
        // now creates a separate file that rollback never deletes.
        await rename(item.path, recovery);
    } catch {
        return item.path;
    }

    try {
        const before = await lstat(recovery, { bigint: true });
        if (before.isFile() && before.ino === item.ino && before.dev === item.dev) {
            const bytes = await readFile(recovery);
            const after = await lstat(recovery, { bigint: true });
            // An editor may still have the moved file open for writing.
            if (bytes.equals(Buffer.from(item.svg)) && before.mtimeNs === after.mtimeNs && before.ctimeNs === after.ctimeNs) {
                await unlink(recovery);
                return;
            }
        }
        await restoreExclusive(recovery, item.path);
        await unlink(recovery);
        return item.path;
    } catch {
        // If the original name was reclaimed, report where the other version is kept.
        return recovery;
    }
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
    const added: IAddition[] = [];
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
            const preserved = await rollbackAddition(target.root, item);
            if (preserved) {
                remaining.push(preserved);
            }
        }
        if (remaining.length) {
            throw new Error(String(error) + ' Preserved: ' + remaining.join(', '));
        }
        throw error;
    }
    return { imported: true };
};
