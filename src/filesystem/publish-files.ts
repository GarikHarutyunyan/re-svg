import { promises as fs, type BigIntStats } from 'node:fs';
import { resolve } from 'node:path';

import { checkIdentity, createFile, replaceFile } from './atomic-file';
import { WriteConflict, type VerifyLock } from './project-write';
import { readFileIfPresent, statIfPresent } from '../generator/generated-assets';

export interface IFileChange {
    path: string;
    isLockedMapping?: boolean;
    before?: Buffer;
    after?: Buffer | string;
}

async function apply(path: string, before?: Buffer, after?: Buffer, verify?: VerifyLock, identity?: BigIntStats) {
    if (before === undefined) {
        return after === undefined ? undefined : createFile(path, after, verify);
    }

    const checkDestination = async () => {
        if (!(await readFileIfPresent(path))?.equals(before)) {
            throw new Error('File changed during generation: ' + path);
        }
        await verify?.();
        if (identity) {
            await checkIdentity(path, identity);
        }
    };

    if (after === undefined) {
        await checkDestination();
        await fs.unlink(path);
    } else {
        return replaceFile(path, after, checkDestination);
    }
}

// Validate the whole batch first. Reverse only the changes this operation completed.
export async function publishFiles<T>(changes: IFileChange[], finish: () => Promise<T>, verify?: VerifyLock): Promise<T> {
    const paths = new Set<string>();
    const mappings = new Map<string, Buffer>();
    const writes: Array<{ path: string; before?: Buffer; after?: Buffer }> = [];

    for (const change of changes) {
        const { before } = change;
        const entry = await statIfPresent(change.path);
        const path = entry ? await fs.realpath(change.path) : resolve(change.path);
        // A parent can redirect this lookup and switch back before the next lock check.
        if (change.isLockedMapping && path !== change.path) {
            throw new WriteConflict('Codepoint mapping target changed: ' + change.path);
        }
        const key = process.platform === 'win32' ? path.toLowerCase() : path;

        if (paths.has(key) || (entry && !before) || (before && !(await readFileIfPresent(path))?.equals(before))) {
            throw new Error('File changed or conflicting destination: ' + change.path);
        }

        paths.add(key);
        const after = typeof change.after === 'string' ? Buffer.from(change.after) : change.after;

        // Assets depend on the mapping even when it needs no write.
        if (change.isLockedMapping && after) {
            mappings.set(path, after);
        }

        if (after && before?.equals(after)) {
            continue;
        }

        writes.push({ path, before, after });
    }

    const completed: Array<{ write: typeof writes[number]; identity?: BigIntStats }> = [];

    try {
        for (const write of writes) {
            const identity = await apply(write.path, write.before, write.after, verify);
            completed.push({ write, identity });
        }

        const result = await finish();
        for (const [path, expected] of mappings) {
            if (!(await readFileIfPresent(path))?.equals(expected)) {
                throw new WriteConflict('Codepoint mapping changed during publication: ' + path);
            }
        }
        await verify?.();
        return result;
    } catch (error) {
        const failures: unknown[] = [];

        // A new owner can publish identical bytes. Roll back only the actual file we wrote.
        for (const { write, identity } of completed.reverse()) {
            try {
                await apply(write.path, write.after, write.before, undefined, identity);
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
