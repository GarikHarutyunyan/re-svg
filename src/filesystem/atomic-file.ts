import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { dirname, join } from 'node:path';

import type { VerifyLock } from './project-write';

export async function replaceFile(path: string, content: string | Buffer, verify?: VerifyLock) {
    const temporaryPath = join(dirname(path), `.re-svg-${randomUUID()}.tmp`);
    const temporary = await fs.open(temporaryPath, 'wx');
    try {
        let identity;
        try {
            await temporary.writeFile(content);
            // Capture the staged file's identity before rename exposes it to other writers.
            identity = await temporary.stat({ bigint: true });
        }
        finally {
            await temporary.close();
        }
        await verify?.();
        await fs.rename(temporaryPath, path);
        return identity;
    }
    finally {
        await fs.rm(temporaryPath, { force: true });
    }
}
