import { promises as fs } from 'fs';
import { dirname } from 'path';

import { replaceFile } from './atomic-file';

const firstCodepoint = 0xF101;
const lastBmpPrivateUse = 0xF8FF;
const firstSupplementaryPrivateUse = 0xF0000;
const lastSupplementaryPrivateUse = 0xFFFFD;

export async function readCodepoints(path: string, source?: string): Promise<Map<string, number> | undefined> {
    try {
        source ??= await fs.readFile(path, 'utf8');
    }
    catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return undefined;
        }

        throw error;
    }
    try {
        const parsed: unknown = JSON.parse(source.replace(/^\uFEFF/, ''));

        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('Expected an object mapping icon IDs to integers.');
        }

        const codepoints = new Map<string, number>();
        const used = new Set<number>();
        for (const [id, codepoint] of Object.entries(parsed)) {
            if (!Number.isInteger(codepoint) || codepoint < 1 || codepoint > 0x10FFFF ||
                (codepoint >= 0xD800 && codepoint <= 0xDFFF) || used.has(codepoint)) {
                throw new Error(`Invalid or duplicate codepoint for "${id}".`);
            }

            codepoints.set(id, codepoint);
            used.add(codepoint);
        }
        return codepoints;
    }
    catch (error) {
        throw new Error(`Invalid codepoint mapping at ${path}: ${(error as Error).message}`);
    }
}

export function assignCodepoints(ids: string[], history: ReadonlyMap<string, number>) {
    const saved = new Map(history);
    const used = new Set(saved.values());
    const active = new Map<string, number>();
    let candidate = firstCodepoint;
    for (const id of ids) {
        let codepoint = saved.get(id);

        if (codepoint === undefined) {
            while (used.has(candidate) || (candidate > lastBmpPrivateUse && candidate < firstSupplementaryPrivateUse)) {
                candidate = candidate === lastBmpPrivateUse + 1 ? firstSupplementaryPrivateUse : candidate + 1;
            }

            if (candidate > lastSupplementaryPrivateUse) {
                throw new Error('No unused private-use codepoints remain.');
            }

            codepoint = candidate++;
            saved.set(id, codepoint);
            used.add(codepoint);
        }

        active.set(id, codepoint);
    }
    return { active: Object.fromEntries(active), saved };
}

export async function withCodepointLock<T>(path: string, operation: () => Promise<T>, description = 'Codepoint mapping'): Promise<T> {
    await fs.mkdir(dirname(path), { recursive: true });
    const lockPath = `${path}.lock`;
    const lock = await fs.open(lockPath, 'wx').catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'EEXIST') {
            throw new Error(`${description} is locked: ${lockPath}. Wait for the other generation to finish.`);
        }

        throw error;
    });
    try {
        return await operation();
    }
    finally {
        try {
            await lock.close();
        }
        finally {
            await fs.unlink(lockPath);
        }
    }
}

export async function saveCodepoints(path: string, codepoints: ReadonlyMap<string, number>): Promise<void> {
    await replaceFile(path, JSON.stringify(Object.fromEntries(codepoints), null, 2) + '\n');
}
