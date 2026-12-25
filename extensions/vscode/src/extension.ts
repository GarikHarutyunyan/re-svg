import { randomBytes } from 'node:crypto';

import * as vscode from 'vscode';

import { projectAction, selectedFiles, report } from './actions';
import { setupProject } from './setup';
import { readLocalGallery } from './read-gallery';
import { createProjectController, preferredProject } from './project-controller';
import { inspectProject, workspacePath } from './project-state';

import { galleryVisibility, type IViewState } from '../view-state';
import type { ITarget } from './project-tools';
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
    let active: { key: string; label: string; uri: vscode.Uri; project: IProject; folder: vscode.WorkspaceFolder } | undefined;
    let projectId = 0;
    let epoch = 0;
    let settingsRevision = 0;
    let editorRevision = 0;
    let section: IViewState['section'] = 'gallery';
    let incoming: IViewState['incoming'];
    let hasDraft = false;
    let operation: AbortController | undefined;
    // A webview must receive a successful review for this project before it can import.
    let reviewed: string | undefined;
    let selection = 0;
    let query = '';
    let notice = 'Finding projects…';

    const visibilityOf = (view: vscode.WebviewPanel | vscode.WebviewView) => {
        return galleryVisibility(view === sidebar, view.visible, !!panel?.visible && section === 'gallery');
    };

    const sync = (view: vscode.WebviewPanel | vscode.WebviewView) => {
        const state: IViewState = {
            projectId, label: active?.label, query, notice, epoch, settingsRevision, editorRevision, section, hasDraft,
            isBusy: !!operation, isTrusted: vscode.workspace.isTrusted,
            incoming: view === panel ? incoming : undefined,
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

    const ensureReady = () => {
        if (operation || hasDraft) {
            throw new Error('Finish the operation or save or reload your configuration first.');
        }
    };

    const perform = async <T>(work: (signal: AbortSignal) => Promise<T>) => {
        if (operation) {
            throw new Error('A project operation is already running.');
        }
        const task = new AbortController();
        operation = task;
        update();
        try {
            return await vscode.window.withProgress(
                { location: vscode.ProgressLocation.Notification, title: 'Re Svg', cancellable: false },
                () => { return work(task.signal); }
            );
        } finally {
            operation = undefined;
            update();
        }
    };

    const action = async (request: Record<string, unknown>, isEditor: boolean) => {
        const selected = active;
        if (!selected) {
            throw new Error('Select a project first.');
        }
        const target: ITarget = {
            root: selected.folder.uri.fsPath, path: selected.uri.fsPath,
            check: () => {
                if (!vscode.workspace.isTrusted || selected !== active ||
                    vscode.workspace.getWorkspaceFolder(selected.uri)?.uri.toString() !== selected.folder.uri.toString()) {
                    throw new Error('Select a trusted local project.');
                }
                if (vscode.workspace.textDocuments.some(doc => { return doc.isDirty && doc.uri.toString() === selected.key; })) {
                    throw new Error('Save the open configuration file first.');
                }
            }
        };
        const { type } = request;
        if (type === 'review' || type === 'directory' || type === 'config') {
            const result = await projectAction(target, request, new AbortController().signal);
            if (type === 'review' && result && typeof result === 'object' && 'rows' in result && selected === active) {
                reviewed = result.rows.some(row => { return row.error; }) ? undefined : result.version;
            }
            return result;
        }
        if (hasDraft && !(isEditor && type === 'save')) {
            throw new Error('Save or reload the configuration draft first.');
        }
        if (type === 'import' && (!reviewed || request.version !== reviewed)) {
            throw new Error('Review these SVGs again before importing.');
        }
        const result = await perform(async signal => {
            const check = () => { signal.throwIfAborted(); target.check(); };
            return projectAction({ ...target, check }, request, signal);
        });
        // Only a sidebar save should reload the clean form. A form's own save
        // already accepts the new version and should keep its confirmation visible.
        if (type === 'save' && !isEditor && !hasDraft) {
            editorRevision++;
        }
        reviewed = undefined;
        // Invalidate the old clipboard snapshot before either view can request the new gallery.
        controller.select(active?.project);
        epoch++;
        update();
        return result;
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

            if (request.projectId !== projectId || (!view.visible && request.type !== 'draft')) {
                return;
            }

            const type = request.type;
            if (type === 'draft' && view === panel) {
                hasDraft = request.isDirty === true;
                update();
                return;
            }
            if (type === 'received' && view === panel) {
                incoming = undefined;
                return;
            }
            if (type === 'setup' || type === 'add' || type === 'select' || type === 'open' || type === 'settings') {
                await report(async () => {
                    ensureReady();
                    if (type === 'setup') {
                        await setup();
                    } else if (type === 'add') {
                        await add();
                    } else if (type === 'select' || !active) {
                        await choose(type === 'select' ? 'select' : 'open');
                    } else {
                        section = type === 'settings' ? 'settings' : 'gallery';
                        showEditor();
                    }
                });
                return;
            }

            const canBrowse = () => { return isCurrent() && visibilityOf(view).canBrowse; };
            if (!active) {
                return;
            }

            if (request.type === 'query' && typeof request.query === 'string') {
                if (canBrowse()) {
                    query = request.query;
                }
                return;
            }

            if (typeof request.id !== 'string' || !request.id) {
                return;
            }

            const selected = active;
            let response: { result?: unknown; error?: string };
            try {
                if (type === 'snapshot' || type === 'load' || type === 'copy') {
                    if (!canBrowse()) {
                        return;
                    }
                    // Manual refresh in either view must also replace the sidebar's saved version.
                    if (type === 'load' && sidebar) {
                        settingsRevision++;
                        sync(sidebar);
                    }
                    response = { result: await controller.request(selected.project, request, canBrowse) };
                } else {
                    response = { result: await action(request, view === panel) };
                }
            } catch (error) {
                if (type === 'save' && sidebar && selected === active) {
                    settingsRevision++;
                    sync(sidebar);
                }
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
                hasDraft = false;
                incoming = undefined;
                section = 'gallery';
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
            panel = vscode.window.createWebviewPanel('reSvg.gallery', 'Re Svg', vscode.window.activeTextEditor?.viewColumn ?? vscode.ViewColumn.One, { ...options, retainContextWhenHidden: true });
            connect(panel);
        }
        update();
    };

    const choose = async (action: 'open' | 'select' | 'discover') => {
        if (action !== 'discover') {
            ensureReady();
        }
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

        if (!folder || !project || !isAvailable) {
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
            ensureReady();
            active = { ...choice, project, folder };
            section = 'gallery';
            incoming = undefined;
            reviewed = undefined;
            controller.select(project);
            projectId++;
            query = '';
        }

        if (action === 'open' || (!panel?.visible && !sidebar?.visible && action === 'select')) {
            section = 'gallery';
            showEditor();
        } else {
            update();
        }
    };

    const add = async (files?: readonly vscode.Uri[]) => {
        ensureReady();
        if (!vscode.workspace.isTrusted) {
            throw new Error('Trust this workspace before adding icons.');
        }
        if (!active) {
            await choose('open');
        }
        const selected = active;
        if (!selected) {
            return;
        }
        const batch = await selectedFiles(files);
        if (batch && selected === active) {
            ensureReady();
            incoming = batch;
            section = 'gallery';
            showEditor();
        }
    };

    const setup = async () => {
        ensureReady();
        const result = await perform(async signal => {
            const check = () => {
                signal.throwIfAborted();
                if (!vscode.workspace.isTrusted) {
                    throw new Error('Trust this workspace before setup.');
                }
            };
            check();
            return setupProject(signal, check);
        });
        if (result) {
            await context.workspaceState.update(selectionKey, result.uri.toString());
            active = undefined;
            controller.select();
            await choose('open');
            if (!result.hasIcons && active) {
                await add();
            }
        }
    };

    context.subscriptions.push(
        vscode.workspace.onDidGrantWorkspaceTrust(update),
        vscode.workspace.onDidChangeWorkspaceFolders(() => {
            operation?.abort();
            if (!hasDraft && !operation) {
                void report(() => { return choose('discover'); });
            }
        }),
        vscode.commands.registerCommand('reSvg.setup', () => { return report(setup); }),
        vscode.commands.registerCommand('reSvg.generate', () => { return report(async () => {
            if (!active) {
                await choose('open');
            }
            if (active) {
                await action({ type: 'generate' }, false);
            }
        }); }),
        vscode.commands.registerCommand('reSvg.addIcons', (file?: vscode.Uri, files?: vscode.Uri[]) => {
            const selection = files?.length ? files : file && [file];
            return report(() => { return add(selection); });
        }),
        vscode.commands.registerCommand('reSvg.openGallery', () => { return report(async () => { await choose('open'); }); }),
        vscode.commands.registerCommand('reSvg.selectProject', () => { return report(async () => { await choose('select'); }); }),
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
            operation?.abort();
            panel?.dispose();
            sidebar = undefined;
            controller.select();
        } }
    );
};
