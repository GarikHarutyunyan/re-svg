import { promises as fs } from 'fs';
import { dirname, resolve } from 'path';
import type { IconFontConfig } from './index';

export const configFilename = 're-svg.config.json';
export const defaultFontName = 're-svg-icons';
export const defaultOutputDir = './src/generated/icons';

export async function readProjectConfig(filename?: string): Promise<Partial<IconFontConfig> | undefined> {
  const path = resolve(filename ?? configFilename);
  let text: string;
  try {
    text = await fs.readFile(path, 'utf8');
  } catch (error) {
    if (filename === undefined && (error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw new Error(`Cannot read config at ${path}: ${(error as Error).message}`);
  }

  return parseProjectConfig(text, path);
}

export function parseProjectConfig(text: string, path: string): Partial<IconFontConfig> {
  try {
    const value: unknown = JSON.parse(text.replace(/^\uFEFF/, ''));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a JSON object.');
    const config: Partial<IconFontConfig> = {};
    const { react, ...settings } = value as Record<string, unknown>;
    for (const [key, entry] of Object.entries(settings)) {
      switch (key) {
        case 'inputDir':
        case 'outputDir':
        case 'codepointsFile':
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
    if (react !== undefined) {
      if (!react || typeof react !== 'object' || Array.isArray(react)) {
        throw new Error('react must be a JSON object.');
      }
      for (const [key, entry] of Object.entries(react)) {
        switch (key) {
          case 'componentPath':
            if (typeof entry !== 'string' || !entry.trim()) throw new Error('react.componentPath must be a non-empty path.');
            config.reactComponent = resolve(dirname(path), entry);
            break;
          case 'componentName':
            if (typeof entry !== 'string') throw new Error('react.componentName must be a string.');
            config.reactComponentName = entry;
            break;
          default:
            throw new Error(`Unknown setting "react.${key}".`);
        }
      }
    }
    return config;
  } catch (error) {
    throw new Error(`Invalid config at ${path}: ${(error as Error).message}`);
  }
}