import { readFile, readdir, realpath } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

import { generationDefaults, resolveGenerationConfig } from '../../../src/config/generation-config';
import { parseProjectConfig } from '../../../src/config/project-config';
import { fontPaths } from '../../../src/generator/font-state';

export const workspacePath = async (workspaceRoot: string, path: string) => {
    const canonical = await realpath(path);
    const fromRoot = relative(await realpath(workspaceRoot), canonical);

    if (isAbsolute(fromRoot) || fromRoot === '..' || fromRoot.startsWith('..' + sep)) {
        throw new Error('Gallery resources must stay inside the selected workspace, including symlinks.');
    }

    return canonical;
};

export const readConfig = async (root: string, path: string) => {
    const config = parseProjectConfig(await readFile(await workspacePath(root, path), 'utf8'), path);
    const outputDir = config.outputDir ?? resolve(dirname(path), generationDefaults.outputDir);
    const resolved = resolveGenerationConfig({ ...config, inputDir: config.inputDir ?? dirname(path), outputDir });
    return { config, resolved };
};

const optional = async <T>(read: () => Promise<T>) => {
    try {
        return await read();
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
            throw error;
        }

        return undefined;
    }
};

export const localPackage = async (root: string, folder: string) => {
    while (true) {
        const path = join(folder, 'node_modules', 're-svg-pack', 'package.json');
        const manifest = await optional(async () => { return readFile(await workspacePath(root, path), 'utf8'); });

        if (manifest !== undefined) {
            const pkg = JSON.parse(manifest);
            if (pkg?.name !== 're-svg-pack' || pkg.version !== '1.0.0') {
                return { status: 'incompatible' } as const;
            }
            const cli = await optional(() => { return workspacePath(root, join(dirname(path), 'lib', 'cli.js')); });
            return cli ? { status: 'compatible', cli } as const : { status: 'incomplete' } as const;
        }

        if (!relative(root, folder) || dirname(folder) === folder) {
            return { status: 'missing' } as const;
        }

        folder = dirname(folder);
    }
};

export const requireGenerator = async (root: string, folder: string) => {
    const pkg = await localPackage(root, folder);
    if (pkg.status === 'incomplete') {
        throw new Error('The local generator is missing. Reinstall re-svg-pack@1.0.0 to continue.');
    }
    if (pkg.status !== 'compatible') {
        throw new Error(`Local re-svg-pack is ${pkg.status}. Install re-svg-pack@1.0.0 to continue.`);
    }
    return pkg.cli;
};

export const hasSvg = async (folder: string): Promise<boolean> => {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
        if (entry.isFile() && /\.svg$/i.test(entry.name)) {
            return true;
        }

        if (entry.isDirectory() && entry.name !== 'node_modules' && entry.name !== '.git' && await hasSvg(join(folder, entry.name))) {
            return true;
        }
    }

    return false;
};

// Setup must work before the first generation. A metadata file alone does not verify a gallery.
export const inspectProject = async (root: string, configPath: string) => {
    const { status: dependency } = await localPackage(root, dirname(configPath));
    const project = await optional(() => { return readConfig(root, configPath); });

    if (!project) {
        return { dependency, hasConfig: false } as const;
    }

    const { config, resolved } = project;
    const input = config.inputDir;
    const source = input ? await optional(async () => { return hasSvg(await workspacePath(root, input)); }) : undefined;
    const metadata = await optional(() => { return workspacePath(root, fontPaths(resolved).galleryPath); });
    return { dependency, hasConfig: true, source: source === undefined ? 'missing' : source ? 'populated' : 'empty',
        hasMetadata: !!metadata } as const;
};
