import { promises as fs } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { replaceFile } from './atomic-file';
import type { VerifyLock } from './project-write';
import { readFileIfPresent, statIfPresent } from '../generator/generated-assets';

export interface IFileChange {
    path: string;
    before?: Buffer;
    after?: Buffer | string;
}

async function apply(path: string, before?: Buffer, after?: Buffer, verify?: VerifyLock) {
    if (before === undefined) {
        if (after === undefined) {
            return;
        }

        await fs.mkdir(dirname(path), { recursive: true });
        await verify?.();
        const file = await fs.open(path, 'wx');

        try {
            try {
                await file.writeFile(after);
            } finally {
                await file.close();
            }
        } catch (error) {
            await fs.unlink(path);
            throw error;
        }

        return;
    }

    if (!(await readFileIfPresent(path))?.equals(before)) {
        throw new Error('File changed during generation: ' + path);
    }

    if (after === undefined) {
        await verify?.();
        await fs.unlink(path);
    } else {
        await replaceFile(path, after, verify);
    }
}

// Validate the whole batch first. Reverse only the changes this operation completed.
export async function publishFiles<T>(changes: IFileChange[], finish: () => Promise<T>, verify?: VerifyLock): Promise<T> {
    const paths = new Set<string>();
    const writes: Array<{ path: string; before?: Buffer; after?: Buffer }> = [];

    for (const change of changes) {
        const { before } = change;
        const entry = await statIfPresent(change.path);
        const path = entry ? await fs.realpath(change.path) : resolve(change.path);
        const key = process.platform === 'win32' ? path.toLowerCase() : path;

        if (paths.has(key) || (entry && !before) || (before && !(await readFileIfPresent(path))?.equals(before))) {
            throw new Error('File changed or conflicting destination: ' + change.path);
        }

        paths.add(key);
        const after = typeof change.after === 'string' ? Buffer.from(change.after) : change.after;

        if (after && before?.equals(after)) {
            continue;
        }

        writes.push({ path, before, after });
    }

    const completed: typeof writes = [];

    try {
        for (const write of writes) {
            await apply(write.path, write.before, write.after, verify);
            completed.push(write);
        }

        const result = await finish();
        await verify?.();
        return result;
    } catch (error) {
        const failures: unknown[] = [];

        // After losing a lock, undo only files that still match what this batch wrote.
        for (const { path, before, after } of completed.reverse()) {
            try {
                await apply(path, after, before);
            } catch (failure) {
                failures.push(failure);
            }
        }

        if (failures.length) {
            throw new Error('Some files could not be restored: ' + [error, ...failures].join('; '));
        }

        throw error;
    }
}
