import { lstat, mkdir, open, realpath, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export class WriteConflict extends Error {}

export async function withFileLock<T>(path: string, description: string, operation: () => Promise<T>): Promise<T> {
    await mkdir(dirname(path), { recursive: true });
    const lockPath = path + '.lock';
    const lock = await open(lockPath, 'wx').catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'EEXIST') {
            throw new WriteConflict(description + ' is locked: ' + lockPath + '. Wait for the other write to finish and retry.');
        }

        throw error;
    });

    try {
        return await operation();
    } finally {
        try {
            const owned = await lock.stat({ bigint: true });
            const current = await lstat(lockPath, { bigint: true });
            if (owned.dev !== current.dev || owned.ino !== current.ino) {
                throw new WriteConflict('Lock owner changed: ' + lockPath);
            }

            await unlink(lockPath);
        } finally {
            await lock.close();
        }
    }
}

// The config can move both output locks. Serialize the entire operation before reading those paths.
export async function withProjectWrite<T>(root: string, operation: () => Promise<T>): Promise<T> {
    const state = join(await realpath(root), '.re-svg');
    await mkdir(state, { recursive: true });
    if (!(await lstat(state)).isDirectory()) {
        throw new Error('Expected a project state directory at ' + state);
    }

    return withFileLock(join(state, '.project'), 'Project', operation);
}
