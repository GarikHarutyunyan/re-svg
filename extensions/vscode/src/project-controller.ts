import { copyIcon } from './copy-icon';

import type { IGalleryData } from '../../../src/gallery/GalleryApp/GalleryApp.types';

export const preferredProject = <T extends { key: string }>(projects: T[], remembered?: string) => {
    if (remembered) {
        return projects.find(project => { return project.key === remembered; });
    }

    return projects.length === 1 ? projects[0] : undefined;
};

interface IProject {
    readGallery(): Promise<IGalleryData>;
    isAvailable(): Promise<boolean>;
}

export const createProjectController = (clipboard: Parameters<typeof copyIcon>[2]) => {
    let revision = 0;
    let active: IProject | undefined;
    let snapshot: (IGalleryData & { revision: number }) | undefined;

    const select = (project?: IProject) => {
        active = project;
        snapshot = undefined;
        revision++;
    };

    const request = async (project: IProject, message: Record<string, unknown>) => {
        if (active !== project) {
            throw new Error('Project closed or changed.');
        }

        if (message.type === 'load') {
            const current = ++revision;
            const data = await project.readGallery();

            if (!await project.isAvailable() || current !== revision) {
                throw new Error('Gallery refresh superseded or project removed. Retry.');
            }

            snapshot = { ...data, revision: current };
            return snapshot;
        }

        if (message.type === 'copy') {
            if (!await project.isAvailable() || active !== project || !snapshot || snapshot.revision !== revision) {
                return { code: 'stale-copy' };
            }

            return copyIcon(snapshot, message, clipboard);
        }

        throw new Error('Unsupported gallery request.');
    };

    return { select, request };
};
