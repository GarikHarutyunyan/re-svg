import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { writeJsonFile } from './json-file';

const inventoryFormat = 're-svg-assets-v1';

async function readFileIfPresent(path: string): Promise<Buffer | undefined> {
  try {
    return await fs.readFile(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return undefined;
  }
}

function digest(content: string | Buffer): string {
  return createHash('sha256').update(content).digest('hex');
}

export async function readAssetInventory(path: string): Promise<Map<string, string>> {
  const content = await readFileIfPresent(path);
  if (content === undefined) return new Map();

  try {
    const parsed = JSON.parse(content.toString('utf8'));
    if (parsed?.format !== inventoryFormat || !parsed.files || typeof parsed.files !== 'object' || Array.isArray(parsed.files)) {
      throw new Error('Expected a Re Svg asset inventory.');
    }
    const entries = Object.entries(parsed.files);
    if (entries.some(([, hash]) => typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash))) {
      throw new Error('Expected SHA-256 hashes for generated files.');
    }
    return new Map(entries as [string, string][]);
  } catch (error) {
    throw new Error(`Invalid generated asset inventory at ${path}: ${(error as Error).message}`);
  }
}

export async function saveAssetInventory(path: string, files: ReadonlyMap<string, string>): Promise<void> {
  await writeJsonFile(path, { format: inventoryFormat, files: Object.fromEntries(files) });
}

export async function writeGeneratedAsset(
  path: string, extension: string, content: string | Buffer, inventory: Map<string, string>
): Promise<void> {
  await fs.writeFile(path, content);
  inventory.set(extension, digest(content));
}

export async function reconcileEmptyAsset(
  path: string,
  extension: string,
  content: string | undefined,
  requested: boolean,
  inventory: Map<string, string>,
  isLegacyGenerated?: (content: string) => boolean
): Promise<void> {
  // Do not follow symlinks or touch directories during cleanup.
  const entry = await fs.lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  });
  if (entry !== undefined && !entry.isFile()) return;

  const recordedHash = inventory.get(extension);
  const existing = recordedHash !== undefined || isLegacyGenerated !== undefined
    ? await readFileIfPresent(path)
    : undefined;
  if (existing !== undefined && (recordedHash === undefined
    ? isLegacyGenerated?.(existing.toString('utf8'))
    : digest(existing) === recordedHash)) {
    if (content === undefined) {
      await fs.rm(path, { force: true });
      inventory.delete(extension);
    } else {
      await writeGeneratedAsset(path, extension, content, inventory);
    }
  } else if (entry === undefined && requested && content !== undefined) {
    try {
      await fs.writeFile(path, content, { flag: 'wx' });
      inventory.set(extension, digest(content));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
  }
}
