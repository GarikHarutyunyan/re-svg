import { promises as fs, type BigIntStats } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { replaceFile } from './atomic-file';
import type { VerifyLock } from './project-write';
import { readFileIfPresent, statIfPresent } from '../generator/generated-assets';

export interface IFileChange {
    path: string;
    before?: Buffer;
    after?: Buffer | string;
}

async function checkIdentity(path: string, expected: BigIntStats) {
    const current = await fs.lstat(path, { bigint: true });
    if (!current.isFile() || current.dev !== expected.dev || current.ino !== expected.ino ||
        current.birthtimeNs !== expected.birthtimeNs) {
        throw new Error('File replaced during generation: ' + path);
    }
}

async function createFile(path: string, after: Buffer, verify?: VerifyLock) {
    await fs.mkdir(dirname(path), { recursive: true });
    await verify?.();
    const file = await fs.open(path, 'wx');
    let identity: BigIntStats | undefined;
    let written = 0;
    try {
        try {
            identity = await file.stat({ bigint: true });
            // Track acknowledged bytes so cleanup cannot mistake a later edit for a short write.
            while (written < after.length) {
                const { bytesWritten } = await file.write(after, written, after.length - written);
                if (!bytesWritten) {
                    throw new Error('Could not finish writing ' + path);
                }
                written += bytesWritten;
            }
        } finally {
            await file.close();
        }
        return identity;
    } catch (error) {
        try {
            const partial = await readFileIfPresent(path);
            if (partial) {
                if (!identity || !partial.equals(after.subarray(0, written))) {
                    throw new Error('File changed during generation: ' + path);
                }
                await checkIdentity(path, identity);
                await fs.unlink(path);
            }
        } catch (cleanup) {
            throw new AggregateError([error, cleanup], String(error) + '; could not safely remove ' + path + ': ' + String(cleanup));
        }
        throw error;
    }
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

    const completed: Array<{ write: typeof writes[number]; identity?: BigIntStats }> = [];

    try {
        for (const write of writes) {
            const identity = await apply(write.path, write.before, write.after, verify);
            completed.push({ write, identity });
        }

        const result = await finish();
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
