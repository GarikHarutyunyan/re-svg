import { copyIcon } from './copy-icon';

import type { IGalleryData } from '../../../src/gallery/GalleryApp/GalleryApp.types';

export const preferredProject = <T extends { key: string }>(projects: T[], remembered?: string) => {
    if (remembered) {
        return projects.find(project => { return project.key === remembered; });
    }

    return projects.length === 1 ? projects[0] : undefined;
};

export interface IProject {
    readGallery(): Promise<IGalleryData>;
    isAvailable(): Promise<boolean>;
}

export const createProjectController = (clipboard: Parameters<typeof copyIcon>[2]) => {
    let revision = 0;
    let copySequence = 0;
    let writing = Promise.resolve();
    let active: IProject | undefined;
    let snapshot: (IGalleryData & { revision: number }) | undefined;

    const select = (project?: IProject) => {
        active = project;
        snapshot = undefined;
        revision++;
    };

    const request = async (project: IProject, message: Record<string, unknown>, isCurrent = () => { return true; }) => {
        if (active !== project) {
            throw new Error('Project closed or changed.');
        }

        if (message.type === 'snapshot' && snapshot) {
            const cached = snapshot;
            if (await project.isAvailable() && cached === snapshot) {
                return cached;
            }

            if (cached === snapshot) {
                snapshot = undefined;
            }
            throw new Error('Gallery changed or project unavailable. Refresh to retry.');
        }

        if (message.type === 'load' || message.type === 'snapshot') {
            snapshot = undefined;
            const current = ++revision;
            const data = await project.readGallery();

            if (!await project.isAvailable() || current !== revision) {
                throw new Error('Gallery refresh superseded or project removed. Retry.');
            }

            snapshot = { ...data, revision: current };
            return snapshot;
        }

        if (message.type === 'copy') {
            const current = ++copySequence;
            const expected = snapshot;
            const isAvailable = await project.isAvailable();

            if (!isAvailable && expected === snapshot) {
                snapshot = undefined;
            }

            // A slower filesystem check must never overwrite a later click.
            const write = writing.then(() => {
                if (!isCurrent() || !isAvailable || current !== copySequence || active !== project || !expected || expected !== snapshot) {
                    return { code: 'stale-copy' } as const;
                }

                return copyIcon(expected, message, clipboard);
            });
            writing = write.then(() => {}, () => {});
            return write;
        }

        throw new Error('Unsupported gallery request.');
    };

    return { select, request };
};
