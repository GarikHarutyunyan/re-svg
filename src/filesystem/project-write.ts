/// <reference lib="es2021.promise" />
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { dirname, join } from 'node:path';

export class WriteConflict extends Error {}

export type VerifyLock = () => Promise<void>;

export async function withFileLock<T>(path: string, description: string, operation: (verify: VerifyLock) => Promise<T>): Promise<T> {
    await fs.mkdir(dirname(path), { recursive: true });
    const lockPath = path + '.lock';
    const marker = join(lockPath, randomUUID());
    await fs.mkdir(lockPath).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'EEXIST') {
            throw new WriteConflict(description + ' is locked: ' + lockPath + '. Wait for the other write to finish and retry.');
        }

        throw error;
    });

    const lost = new WriteConflict('Lock owner changed: ' + lockPath);
    function ownershipError(error: unknown) {
        const code = (error as NodeJS.ErrnoException)?.code;
        return code === 'ENOENT' || code === 'ENOTDIR' || code === 'ENOTEMPTY' ? lost : error;
    }

    const readOwner = async () => {
        if (!(await fs.lstat(lockPath)).isDirectory()) {
            throw lost;
        }
        return fs.lstat(marker, { bigint: true });
    };

    let hasMarker = false;
    let verifyOwner: VerifyLock | undefined;
    const failures: unknown[] = [];
    try {
        await fs.mkdir(marker);
        hasMarker = true;
        const owner = await readOwner();
        verifyOwner = async () => {
            const current = await readOwner().catch(error => { throw ownershipError(error); });
            if (!current.isDirectory() || current.dev !== owner.dev || current.ino !== owner.ino) {
                throw lost;
            }
        };
        return await operation(verifyOwner);
    } catch (error) {
        failures.push(error);
        throw error;
    } finally {
        try {
            // Never unlink the shared name. A replacement owner has a different marker,
            // so neither removing ours nor removing an empty directory can evict it.
            if (hasMarker) {
                await verifyOwner?.();
                await fs.rmdir(marker);
            }
            await fs.rmdir(lockPath);
        } catch (error) {
            const cleanup = ownershipError(error);
            if (failures.length && failures[0] !== cleanup) {
                throw new AggregateError([...failures, cleanup], String(failures[0]) + '; lock cleanup failed: ' + String(cleanup));
            }
            throw cleanup;
        }
    }
}

// The config can move both output locks. Serialize the entire operation before reading those paths.
export async function withProjectWrite<T>(root: string, operation: (verify: VerifyLock) => Promise<T>): Promise<T> {
    const state = join(await fs.realpath(root), '.re-svg');
    await fs.mkdir(state, { recursive: true });
    if (!(await fs.lstat(state)).isDirectory()) {
        throw new Error('Expected a project state directory at ' + state);
    }

    return withFileLock(join(state, '.project'), 'Project', operation);
}
