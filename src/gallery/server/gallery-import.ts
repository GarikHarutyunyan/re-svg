import { cp, lstat, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, extname, join, resolve } from 'node:path';

import { planGeneration, withGenerationLocks } from '../../generator/generation';
import { publishFiles } from '../../filesystem/publish-files';
import { svgIds, validateUploads, type IUpload, type IUploadReview } from './upload-review';

import type { ResolvedGenerationConfig } from '../../config/generation-config';
import type { VerifyLock } from '../../filesystem/project-write';

export type { IUpload, IUploadReview } from './upload-review';

export async function importUploads<T>(
    config: ResolvedGenerationConfig, uploads: IUpload[], refresh: () => Promise<T>,
    isCurrent: () => Promise<boolean>, verifyProject: VerifyLock
): Promise<undefined | {
    rows: IUploadReview[];
    result?: T;
}> {
    return withGenerationLocks(config, verifyProject, async (verify, mappingPath) => {
        const existing = await svgIds(config.inputDir);
        const rows = validateUploads(config, uploads, existing);

        if (!rows.length || rows.some(row => { return row.error; })) {
            return { rows };
        }

        const temp = await mkdtemp(join(tmpdir(), 're-svg-gallery-import-'));
        const inputDir = join(temp, 'input');
        const sources = rows.map((row, index) => {
            return { path: join(config.inputDir, row.filename), after: uploads[index].svg };
        });

        try {
            await cp(config.inputDir, inputDir, {
                recursive: true,
                filter: async (source) => {
                    if (resolve(source) === resolve(config.inputDir)) {
                        return true;
                    }

                    if (basename(source).startsWith('.')) {
                        return false;
                    }

                    const entry = await lstat(source);
                    return entry.isDirectory() || extname(source).toLowerCase() === '.svg';
                }
            });

            for (const source of sources) {
                await writeFile(join(inputDir, basename(source.path)), source.after, { flag: 'wx' });
            }

            const changes = await planGeneration({ ...config, inputDir }, mappingPath, existing);
            if (!(await isCurrent())) {
                return undefined;
            }

            return { rows, result: await publishFiles([...sources, ...changes], refresh, verify) };
        } finally {
            await rm(temp, { recursive: true, force: true });
        }
    });
}
