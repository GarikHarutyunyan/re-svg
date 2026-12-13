import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { dirname, join } from 'node:path';

export async function replaceFile(path: string, content: string | Buffer): Promise<void> {
    const temporaryPath = join(dirname(path), `.re-svg-${randomUUID()}.tmp`);
    const temporary = await fs.open(temporaryPath, 'wx');
    try {
        try {
            await temporary.writeFile(content);
        }
        finally {
            await temporary.close();
        }
        await fs.rename(temporaryPath, path);
    }
    finally {
        await fs.rm(temporaryPath, { force: true });
    }
}
