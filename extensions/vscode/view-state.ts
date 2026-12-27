import type { IUpload } from '../../src/gallery/server/upload-review';

export interface IViewState {
    projectId: number;
    epoch: number;
    settingsRevision: number;
    editorRevision: number;
    isTrusted: boolean;
    isBusy: boolean;
    hasDraft: boolean;
    section: 'gallery' | 'settings';
    incoming?: IUpload[];
    label?: string;
    configPath?: string;
    needsSetup: boolean;
    generatorIssue?: string;
    hasVisibleSidebar: boolean;
    query: string;
    notice: string;
    isSidebar: boolean;
    isCollapsed: boolean;
    isVisible: boolean;
    canBrowse: boolean;
}

// VS Code can show a gallery in a split without giving it keyboard focus.
export const galleryVisibility = (isSidebar: boolean, isVisible: boolean, isEditorVisible: boolean) => {
    const isCollapsed = isSidebar && isEditorVisible;
    return { isSidebar, isVisible, isCollapsed, canBrowse: isVisible && !isCollapsed };
};
