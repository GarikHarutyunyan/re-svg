import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';

const inventoryFormat = 're-svg-assets-v1';

export async function readFileIfPresent(path: string): Promise<Buffer | undefined> {
    try {
        return await fs.readFile(path);
    }
    catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
            throw error;
        }

        return undefined;
    }
}

export function digest(content: string | Buffer): string {
    return createHash('sha256').update(content).digest('hex');
}

export function parseAssetInventory(path: string, content?: Buffer): Map<string, string> {
    if (content === undefined) {
        return new Map();
    }

    try {
        const parsed = JSON.parse(content.toString('utf8'));

        if (parsed?.format !== inventoryFormat || !parsed.files || typeof parsed.files !== 'object' || Array.isArray(parsed.files)) {
            throw new Error('Expected a Re Svg asset inventory.');
        }

        const entries = Object.entries(parsed.files);

        if (entries.some(([, hash]) => { return typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash); })) {
            throw new Error('Expected SHA-256 hashes for generated files.');
        }

        return new Map(entries as [
            string,
            string
        ][]);
    }
    catch (error) {
        throw new Error(`Invalid generated asset inventory at ${path}: ${(error as Error).message}`);
    }
}

export function serializeInventory(files: ReadonlyMap<string, string>): string {
    const content = { format: inventoryFormat, files: Object.fromEntries(files) };
    return JSON.stringify(content, null, 2) + '\n';
}

export async function statIfPresent(path: string) {
    return fs.lstat(path).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') {
            throw error;
        }

        return undefined;
    });
}

// A filename alone does not grant ownership. Check the live file against the last published bytes.
export async function checkAssetDestination(path: string, extension: string, inventory: ReadonlyMap<string, string>): Promise<Buffer | undefined> {
    const entry = await statIfPresent(path);

    if (!entry) {
        return undefined;
    }

    const expected = inventory.get(extension);

    if (expected && (entry.isFile() || entry.isSymbolicLink())) {
        const target = entry.isSymbolicLink() ? await fs.stat(path) : entry;

        if (target.isFile()) {
            const bytes = await fs.readFile(path);

            if (digest(bytes) === expected) {
                return bytes;
            }
        }
    }

    throw new Error(`Refusing to overwrite an untracked or modified file at ${path}. Move the file or choose another output folder or font name.`);
}
