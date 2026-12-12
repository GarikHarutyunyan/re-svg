import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';

export async function writeJsonFile(path: string, data: unknown): Promise<void> {
  const temporaryPath = `${path}.${randomUUID()}.tmp`;
  const temporary = await fs.open(temporaryPath, 'wx');
  try {
    try {
      await temporary.writeFile(JSON.stringify(data, null, 2) + '\n');
    } finally {
      await temporary.close();
    }
    await fs.rename(temporaryPath, path);
  } finally {
    await fs.rm(temporaryPath, { force: true });
  }
}
