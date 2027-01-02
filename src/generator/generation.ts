import { access, mkdir, realpath, stat } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

import { assignCodepoints, parseCodepoints } from './codepoints';
import { withFileLock, withProjectWrite, WriteConflict, type VerifyLock } from '../filesystem/project-write';
import { discoverIcons } from './font-generator';
import { fontPaths, nextGalleryState, parseGalleryState, warningForMissingMapping } from './font-state';
import { checkAssetDestination, digest, parseAssetInventory, readFileIfPresent, serializeInventory, statIfPresent } from './generated-assets';
import { createReactFiles, renderReactIconData } from '../react/react-files';
import { resolveGenerationConfig, supportedFonts, type ResolvedGenerationConfig } from '../config/generation-config';
import { publishFiles, type IFileChange } from '../filesystem/publish-files';

import type { IIconFontConfig } from '../index';

interface IProjectFile {
    path: string;
    contents?: string;
    starter?: string;
    requiredWrapper?: string;
}

export async function generateProject(config: IIconFontConfig, project?: IProjectFile) {
    const resolved = resolveGenerationConfig(config);
    const { inputDir, outputDir } = resolved;
    await access(inputDir).catch(() => {
        throw new Error(`Input directory does not exist: ${inputDir}`);
    });

    // CLI prompts run outside the lock. Neither a saved config nor an absent one may change meanwhile.
    async function checkProject() {
        if (!project) {
            return;
        }
        if ((await readFileIfPresent(project.path))?.toString('utf8') !== project.contents) {
            throw new WriteConflict('Configuration changed on disk. Check the settings and retry.');
        }
        if (project.requiredWrapper && !(await statIfPresent(project.requiredWrapper))) {
            throw new Error('A temporary output or font name would create the configured component with different asset imports. Run without the override to create it first, or pass --react-component with a separate path.');
        }
    }

    const root = project ? dirname(project.path) : inputDir;
    await withProjectWrite(root, async verifyProject => {
        await checkProject();
        await mkdir(outputDir, { recursive: true }).catch(() => {
            throw new Error(`Cannot create output directory: ${outputDir}`);
        });
        try {
            await withGenerationLocks(resolved, verifyProject, async (verify, mappingPath) => {
                const changes = await planGeneration(resolved, mappingPath);
                await checkProject();
                if (project?.starter !== undefined) {
                    changes.push({ path: project.path, after: project.starter });
                }
                await publishFiles(changes, async () => {}, verify);
            });
        } catch (error) {
            if (error instanceof Error && !(error instanceof WriteConflict) && !(error instanceof AggregateError)) {
                throw new Error(`Font generation failed: ${error.message}`);
            }
            throw error;
        }
    });
}

// Publication follows file symlinks. A new mapping can only resolve its parent.
async function mappingTarget(path: string) {
    return await statIfPresent(path) ? realpath(path) : join(await realpath(dirname(path)), basename(path));
}

export async function withGenerationLocks<T>(
    config: ResolvedGenerationConfig, verifyProject: VerifyLock,
    operation: (verify: VerifyLock, mappingPath: string) => Promise<T>
) {
    const { inventoryPath, codepointsFile } = fontPaths(config);
    return withFileLock(inventoryPath, 'Generated assets', async verifyInventory => {
        await mkdir(dirname(codepointsFile), { recursive: true });
        const target = await mappingTarget(codepointsFile);
        return withFileLock(target, 'Codepoint mapping', verifyMapping => {
            return operation(async () => {
                if (await mappingTarget(codepointsFile) !== target) {
                    throw new WriteConflict('Codepoint mapping target changed: ' + codepointsFile);
                }
                await verifyMapping();
                await verifyInventory();
                await verifyProject();
            }, target);
        });
    });
}

// Read and publish through the locked path even if the configured alias briefly points elsewhere.
export async function planGeneration(config: ResolvedGenerationConfig, codepointsFile: string, existingIds?: string[]): Promise<IFileChange[]> {
    const { name, outputDir, fontTypes, assetTypes, reactComponent, reactComponentName } = config;
    const { inventoryPath, galleryPath } = fontPaths(config);
    const inventoryBytes = await readFileIfPresent(inventoryPath);
    const mappingBytes = await readFileIfPresent(codepointsFile);
    const galleryBytes = await readFileIfPresent(galleryPath);
    const inventory = parseAssetInventory(inventoryPath, inventoryBytes);
    const previous = parseCodepoints(codepointsFile, mappingBytes);
    const history = previous ?? new Map<string, number>();
    const oldState = parseGalleryState(galleryPath, galleryBytes);

    const warning = previous ? undefined : warningForMissingMapping(inventory, oldState);

    if (warning) {
        console.warn(warning);
    }

    const generator = await discoverIcons(config, history.size > 0);
    const { active, saved } = assignCodepoints(generator.ids, history);
    const react = reactComponent === undefined ? undefined
        : createReactFiles(reactComponent, outputDir, name, active, reactComponentName);
    const changes: IFileChange[] = [];
    const hashes: Record<string, string> = {};

    // Validate the snapshot used to assign IDs even when publication skips the mapping write.
    changes.push({
        path: codepointsFile, isLockedMapping: true, before: mappingBytes,
        after: previous && saved.size === previous.size
            ? mappingBytes
            : JSON.stringify(Object.fromEntries(saved), null, 2) + '\n'
    });

    const assets = generator.render ? await generator.render(active) : new Map<string, string | Buffer | undefined>();

    if (!generator.render) {
        for (const format of supportedFonts) {
            assets.set(format, undefined);
        }

        assets.set('css', '');
        for (const extension of ['icon-data.ts', 'icon-data.js']) {
            assets.set(extension, renderReactIconData(name, active, extension === 'icon-data.ts'));
        }
    } else if (react) {
        assets.set(react.dataExtension, react.data);
    }

    // Vite can resolve the .js sibling before the .ts source. Keep both owned modules in sync.
    if (react) {
        const sibling = react.dataExtension === 'icon-data.ts' ? 'icon-data.js' : 'icon-data.ts';
        const path = join(outputDir, name + '.' + sibling);
        const before = await checkAssetDestination(path, sibling, inventory);
        assets.delete(sibling);

        if (before) {
            assets.set(sibling, renderReactIconData(name, active, sibling === 'icon-data.ts'));
        }
    }

    for (const [extension, after] of assets) {
        const path = join(outputDir, name + '.' + extension);
        let before: Buffer | undefined;

        if (!generator.render) {
            const entry = await statIfPresent(path);

            if (entry && !entry.isFile()) {
                continue;
            }

            if (entry) {
                before = await readFileIfPresent(path);

                if (!before || digest(before) !== inventory.get(extension)) {
                    continue;
                }
            } else if (after === undefined || !(assetTypes.includes(extension) || react?.dataExtension === extension)) {
                continue;
            }
        } else {
            before = await checkAssetDestination(path, extension, inventory);
        }

        changes.push({ path, before, after });

        if (after === undefined) {
            inventory.delete(extension);
        } else {
            const hash = digest(after);
            inventory.set(extension, hash);

            if (fontTypes.includes(extension)) {
                hashes[extension] = hash;
            }
        }
    }

    if (reactComponent && react) {
        if (!(await statIfPresent(reactComponent))) {
            changes.push({ path: reactComponent, after: react.component });
        } else if (!(await stat(reactComponent)).isFile()) {
            throw new Error('Expected a React component file at ' + reactComponent);
        }
    }

    const baseline = existingIds && { codepoints: {}, batches: Object.fromEntries(existingIds.map(id => { return [id, 0]; })) };
    const state = nextGalleryState(oldState ?? baseline, active, history, hashes);
    changes.push({ path: galleryPath, before: galleryBytes, after: JSON.stringify(state) + '\n' });

    if (inventory.size || inventoryBytes) {
        changes.push({ path: inventoryPath, before: inventoryBytes, after: serializeInventory(inventory) });
    }

    return changes;
}
