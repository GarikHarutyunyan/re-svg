import { randomBytes } from 'node:crypto';

import * as vscode from 'vscode';

import { readLocalGallery } from './read-gallery';
import { createProjectController, preferredProject } from './project-controller';
import { inspectProject, workspacePath } from './project-state';

import { galleryVisibility, type IViewState } from '../view-state';
import type { IProject } from './project-controller';

const selectionKey = 'reSvg.selectedConfig';

const setupMessage = async (root: string, configPath: string) => {
    const state = await inspectProject(root, configPath);

    if (!state.hasConfig) {
        return 'No re-svg.config.json found. Configure this project with re-svg-pack@1.0.0 first.';
    }

    if (state.dependency !== 'compatible') {
        return 'Local re-svg-pack is ' + state.dependency + '. Install re-svg-pack@1.0.0 and regenerate icons.';
    }

    if (state.source !== 'populated') {
        return 'The SVG input folder is ' + state.source + '. Check inputDir and add SVGs before generating.';
    }

    return state.hasMetadata ? 'Gallery resources changed. Refresh and try again.' : 'Gallery metadata is missing. Generate icons and refresh.';
};

const localProject = (folder: vscode.WorkspaceFolder, uri: vscode.Uri): IProject => {
    const root = folder.uri.fsPath;
    const path = uri.fsPath;
    return {
        isAvailable: async () => {
            try {
                await workspacePath(root, path);
                return vscode.workspace.getWorkspaceFolder(uri)?.uri.toString() === folder.uri.toString();
            } catch {
                return false;
            }
        },
        readGallery: async () => {
            try {
                return await readLocalGallery(root, path);
            } catch (error) {
                if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
                    throw new Error(await setupMessage(root, path));
                }

                throw error;
            }
        }
    };
};

export const activate = (context: vscode.ExtensionContext) => {
    const controller = createProjectController(vscode.env.clipboard);
    const media = vscode.Uri.joinPath(context.extensionUri, 'media');
    const options = { enableScripts: true, localResourceRoots: [media] };
    let panel: vscode.WebviewPanel | undefined;
    let sidebar: vscode.WebviewView | undefined;
    let active: { key: string; label: string; project: IProject } | undefined;
    let projectId = 0;
    let selection = 0;
    let query = '';
    let notice = 'Finding projects…';

    const visibilityOf = (view: vscode.WebviewPanel | vscode.WebviewView) => {
        return galleryVisibility(view === sidebar, view.visible, !!panel?.visible);
    };

    const sync = (view: vscode.WebviewPanel | vscode.WebviewView) => {
        const state: IViewState = {
            projectId, label: active?.label, query, notice,
            ...visibilityOf(view)
        };
        void view.webview.postMessage({ type: 'state', state });
    };

    const update = () => {
        if (sidebar) {
            sync(sidebar);
        }
        if (panel) {
            sync(panel);
        }
    };

    const connect = (view: vscode.WebviewPanel | vscode.WebviewView) => {
        const { webview } = view;
        const isCurrent = () => { return view === panel || view === sidebar; };
        const listener = webview.onDidReceiveMessage(async (message: unknown) => {
            if (!isCurrent() || !message || typeof message !== 'object') {
                return;
            }

            const request = message as Record<string, unknown>;
            if (request.type === 'ready') {
                sync(view);
                return;
            }

            if (request.projectId !== projectId || !view.visible) {
                return;
            }

            if (request.type === 'select' || request.type === 'open') {
                await choose(request.type);
                return;
            }

            const canBrowse = () => { return isCurrent() && visibilityOf(view).canBrowse; };
            if (!active || !canBrowse()) {
                return;
            }

            if (request.type === 'query' && typeof request.query === 'string') {
                query = request.query;
                return;
            }

            if (typeof request.id !== 'string' || !request.id) {
                return;
            }

            const selected = active;
            let response: { result?: unknown; error?: string };
            try {
                response = { result: await controller.request(selected.project, request, canBrowse) };
            } catch (error) {
                response = { error: error instanceof Error ? error.message : String(error) };
            }

            if (isCurrent() && selected === active) {
                await webview.postMessage({ id: request.id, ...response });
            }
        });

        const visibility = 'onDidChangeViewState' in view ? view.onDidChangeViewState(update) : view.onDidChangeVisibility(update);
        view.onDidDispose(() => {
            listener.dispose();
            visibility.dispose();
            if (panel === view) {
                panel = undefined;
            }
            if (sidebar === view) {
                sidebar = undefined;
            }
            if (!panel && !sidebar) {
                selection++;
                query = '';
                active = undefined;
                controller.select();
            }
            update();
        });
        const nonce = randomBytes(16).toString('hex');
        const script = webview.asWebviewUri(vscode.Uri.joinPath(media, 'gallery.js'));
        const css = webview.asWebviewUri(vscode.Uri.joinPath(media, 'gallery.css'));
        webview.html = `<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; font-src data:; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';"><link rel="stylesheet" href="${css}"></head><body><div id="gallery"></div><script nonce="${nonce}" src="${script}"></script></body></html>`;
    };

    const showEditor = () => {
        if (panel) {
            panel.reveal();
        } else {
            panel = vscode.window.createWebviewPanel('reSvg.gallery', 'Re Svg', vscode.window.activeTextEditor?.viewColumn ?? vscode.ViewColumn.One, options);
            connect(panel);
        }
        update();
    };

    const choose = async (action: 'open' | 'select' | 'discover') => {
        const attempt = ++selection;
        const configs = await vscode.workspace.findFiles('**/re-svg.config.json', '**/{node_modules,.git}/**');
        if (attempt !== selection) {
            return;
        }

        const choices = configs.filter(uri => { return uri.scheme === 'file'; }).map(uri => {
            return { key: uri.toString(), label: vscode.workspace.asRelativePath(uri), uri };
        });
        const remembered = active?.key ?? context.workspaceState.get<string>(selectionKey);
        const preferred = preferredProject(choices, remembered);
        if (!preferred && active) {
            controller.select();
            active = undefined;
            projectId++;
            query = '';
        }

        if (!choices.length) {
            notice = vscode.workspace.workspaceFolders?.length
                ? 'No re-svg.config.json found. Configure this project with re-svg-pack@1.0.0 first.'
                : 'Open a local workspace folder first.';
            update();
            if (action !== 'discover') {
                void vscode.window.showInformationMessage(notice);
            }
            return;
        }

        if (!preferred) {
            notice = remembered ? 'Previous project unavailable. Choose a project.' : 'Choose a project to browse its icons.';
            update();
            if (action === 'discover') {
                return;
            }
        }

        const shouldPick = action === 'select' || !preferred;
        const choice = shouldPick ? await vscode.window.showQuickPick(choices, { placeHolder: 'Choose the app to browse' }) : preferred;
        if (!choice || attempt !== selection) {
            return;
        }

        const folder = vscode.workspace.getWorkspaceFolder(choice.uri);
        const project = folder && localProject(folder, choice.uri);
        const isAvailable = project && await project.isAvailable();
        if (attempt !== selection) {
            return;
        }

        if (!project || !isAvailable) {
            notice = 'Select an available re-svg.config.json inside this workspace.';
            update();
            if (action !== 'discover') {
                void vscode.window.showErrorMessage(notice);
            }
            return;
        }

        if (shouldPick) {
            await context.workspaceState.update(selectionKey, choice.key);
            if (attempt !== selection) {
                return;
            }
        }

        if (active?.key !== choice.key) {
            active = { ...choice, project };
            controller.select(project);
            projectId++;
            query = '';
        }

        if (action === 'open' || (!panel?.visible && !sidebar?.visible && action === 'select')) {
            showEditor();
        } else {
            update();
        }
    };

    context.subscriptions.push(
        vscode.commands.registerCommand('reSvg.openGallery', () => { return choose('open'); }),
        vscode.commands.registerCommand('reSvg.selectProject', () => { return choose('select'); }),
        vscode.window.registerWebviewViewProvider('reSvg.galleryView', {
            resolveWebviewView: async view => {
                sidebar = view;
                view.webview.options = options;
                connect(view);
                if (!active) {
                    await choose('discover');
                }
            }
        }),
        { dispose: () => {
            selection++;
            panel?.dispose();
            sidebar = undefined;
            controller.select();
        } }
    );
};
