import { promises as fs } from 'fs';
import { dirname, resolve } from 'path';
import type { IconFontConfig } from './index';

export const configFilename = 're-svg.config.json';

export async function readProjectConfig(filename?: string): Promise<Partial<IconFontConfig> | undefined> {
  const path = resolve(filename ?? configFilename);
  let text: string;
  try {
    text = await fs.readFile(path, 'utf8');
  } catch (error) {
    if (filename === undefined && (error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw new Error(`Cannot read config at ${path}: ${(error as Error).message}`);
  }

  try {
    const value: unknown = JSON.parse(text.replace(/^\uFEFF/, ''));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a JSON object.');
    const config: Partial<IconFontConfig> = {};
    for (const [key, entry] of Object.entries(value)) {
      switch (key) {
        case 'inputDir':
        case 'outputDir':
        case 'reactComponent':
          if (typeof entry !== 'string' || !entry.trim()) throw new Error(`${key} must be a non-empty path.`);
          config[key] = resolve(dirname(path), entry);
          break;
        case 'name':
        case 'reactComponentName':
        case 'fontsUrl':
          if (typeof entry !== 'string') throw new Error(`${key} must be a string.`);
          config[key] = entry;
          break;
        case 'fontTypes':
        case 'assetTypes':
          if (!Array.isArray(entry) || entry.some(item => typeof item !== 'string' || !item.trim())) {
            throw new Error(`${key} must be an array of non-empty strings.`);
          }
          config[key] = entry;
          break;
        default:
          throw new Error(`Unknown setting "${key}".`);
      }
    }
    return config;
  } catch (error) {
    throw new Error(`Invalid config at ${path}: ${(error as Error).message}`);
  }
}