/// <reference lib="es2021.promise" />
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { dirname, join } from 'node:path';

import { statIfPresent } from '../generator/generated-assets';

export class WriteConflict extends Error {}

// Publication may repeat this read-only check on either side of a staged read.
export type VerifyLock = () => Promise<void>;

export async function withFileLock<T>(path: string, description: string, operation: (verify: VerifyLock) => Promise<T>): Promise<T> {
    await fs.mkdir(dirname(path), { recursive: true });
    const lockPath = path + '.lock';
    const busy = new WriteConflict(description + ' is locked: ' + lockPath + '. Wait for the other write to finish and retry.');
    // Respect legacy lock files and empty directories left by an interrupted release.
    if (await statIfPresent(lockPath)) {
        throw busy;
    }

    const marker = randomUUID();
    // Unlike mkdtemp, mkdir supports extended Windows paths for long font names.
    let directory = join(dirname(path), '.re-svg-lock-' + marker);
    await fs.mkdir(directory);
    const lost = new WriteConflict('Lock owner changed: ' + lockPath);
    function ownershipError(error: unknown) {
        const code = (error as NodeJS.ErrnoException)?.code;
        return code === 'ENOENT' || code === 'ENOTDIR' || code === 'ENOTEMPTY' ? lost : error;
    }

    const readOwner = async () => {
        if (!(await fs.lstat(directory)).isDirectory()) {
            throw lost;
        }
        return fs.lstat(join(directory, marker), { bigint: true });
    };

    let hasMarker = false;
    let verifyOwner: VerifyLock | undefined;
    const failures: unknown[] = [];
    try {
        await fs.mkdir(join(directory, marker));
        hasMarker = true;
        const owner = await readOwner();
        verifyOwner = async () => {
            const current = await readOwner().catch(error => { throw ownershipError(error); });
            if (!current.isDirectory() || current.dev !== owner.dev || current.ino !== owner.ino) {
                throw lost;
            }
        };
        // Publish a nonempty directory in one rename. A racing writer cannot add its
        // marker to our lock or replace a directory that already contains a marker.
        try {
            await fs.rename(directory, lockPath);
        } catch (error) {
            if (await statIfPresent(lockPath)) {
                throw busy;
            }
            throw error;
        }
        directory = lockPath;
        await verifyOwner();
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
                await fs.rmdir(join(directory, marker));
            }
            await fs.rmdir(directory);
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
