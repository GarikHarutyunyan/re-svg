import { randomUUID } from 'node:crypto';
import { promises as fs, watch, type BigIntStats, type FSWatcher } from 'node:fs';
import { dirname, join } from 'node:path';

import type { VerifyLock } from './project-write';

export async function checkIdentity(path: string, expected: BigIntStats) {
    const current = await fs.lstat(path, { bigint: true });
    if (!current.isFile() || current.dev !== expected.dev || current.ino !== expected.ino ||
        current.birthtimeNs !== expected.birthtimeNs) {
        throw new Error('File replaced during write: ' + path);
    }
    return current;
}

async function validateContents(path: string, identity: BigIntStats, bytes: Buffer) {
    const before = await checkIdentity(path, identity);
    if (!(await fs.readFile(path)).equals(bytes)) {
        throw new Error('File changed during write: ' + path);
    }
    return before;
}

async function checkUnchanged(path: string, before: BigIntStats) {
    const current = await checkIdentity(path, before);
    if (current.size !== before.size || current.mtimeNs !== before.mtimeNs || current.ctimeNs !== before.ctimeNs) {
        throw new Error('File changed during write: ' + path);
    }
}

async function discardFailedWrite(
    path: string, identity: BigIntStats | undefined, bytes: Buffer, error: unknown, checkMonitor?: () => void
): Promise<never> {
    try {
        if (!identity) {
            throw new Error('Could not verify file ownership');
        }
        const before = await validateContents(path, identity, bytes);
        await checkUnchanged(path, before);
        checkMonitor?.();
        await fs.unlink(path);
    } catch (cleanup) {
        if ((cleanup as NodeJS.ErrnoException).code !== 'ENOENT') {
            throw new AggregateError([error, cleanup], String(error) + '; could not safely remove ' + path + ': ' + String(cleanup));
        }
    }
    throw error;
}

export async function createFile(path: string, after: Buffer, verify?: VerifyLock) {
    await fs.mkdir(dirname(path), { recursive: true });
    await verify?.();
    const file = await fs.open(path, 'wx');
    let identity: BigIntStats | undefined;
    let written = 0;
    const failures: unknown[] = [];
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
    } catch (error) {
        failures.push(error);
    }
    try {
        await file.close();
    } catch (error) {
        failures.push(error);
    }
    if (identity && !failures.length) {
        return identity;
    }
    const error = failures.length === 1 ? failures[0] : new AggregateError(failures, failures.join('; '));
    return discardFailedWrite(path, identity, after.subarray(0, written), error);
}

export async function replaceFile(path: string, content: string | Buffer, verify?: VerifyLock) {
    const temporaryPath = join(dirname(path), `.re-svg-${randomUUID()}.tmp`);
    const bytes = typeof content === 'string' ? Buffer.from(content) : content;
    const identity = await createFile(temporaryPath, bytes);
    let monitor: FSWatcher;
    let hasChanged = false;
    let monitorError: Error | undefined;

    function monitoringFailure(error: unknown) {
        return new AggregateError([error], 'Monitoring failed while replacing ' + path +
            '. Inspect temporary file ' + temporaryPath + ': ' + String(error));
    }

    function checkMonitor() {
        if (monitorError) {
            throw monitorError;
        }
        if (hasChanged) {
            throw new Error('File changed during write: ' + temporaryPath);
        }
    }

    function discard(error: unknown) {
        return discardFailedWrite(temporaryPath, identity, bytes, error, checkMonitor);
    }

    async function verifyDestination() {
        try {
            await verify?.();
        } catch (error) {
            return discard(error);
        }
    }

    // A same-size edit can leave timestamps unchanged. Even rollback needs a live monitor.
    try {
        monitor = watch(temporaryPath, { persistent: false }, () => { hasChanged = true; });
    } catch (error) {
        throw monitoringFailure(error);
    }
    monitor.on('error', error => { monitorError = monitoringFailure(error); });
    try {
        await verifyDestination();
        const staged = await validateContents(temporaryPath, identity, bytes);
        await verifyDestination();
        await checkUnchanged(temporaryPath, staged);
        checkMonitor();
        try {
            await fs.rename(temporaryPath, path);
            return identity;
        } catch (error) {
            return await discard(error);
        }
    } catch (error) {
        // A content or identity check can fail before the monitor guard runs.
        const failures = error instanceof AggregateError ? error.errors : [error];
        if (monitorError && error !== monitorError && !failures.includes(monitorError)) {
            throw new AggregateError([error, monitorError], String(error) + '; ' + monitorError.message);
        }
        throw error;
    } finally {
        // Await cleanup above so that a late edit or monitor failure can veto the unlink.
        monitor.close();
    }
}
