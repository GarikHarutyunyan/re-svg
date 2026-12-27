import { randomBytes } from 'node:crypto';
import { basename, dirname } from 'node:path';

import * as vscode from 'vscode';

import { projectAction, selectedFiles, report } from './actions';
import { setupProject } from './setup';
import { readLocalGallery } from './read-gallery';
import { createProjectController, preferredProject } from './project-controller';
import { inspectProject, requireGenerator, workspacePath } from './project-state';

import { galleryVisibility, type IViewState } from '../view-state';
import type { ITarget } from './project-tools';
import type { IProject } from './project-controller';

const selectionKey = 'reSvg.selectedConfig';
const missingConfigMessage = 'No re-svg.config.json found. Open a configured folder or run Re Svg: Set Up Project in a trusted workspace.';

const setupMessage = async (root: string, configPath: string) => {
    const state = await inspectProject(root, configPath);

    if (!state.hasConfig) {
        return missingConfigMessage;
    }

    if (!state.hasMetadata) {
        const next = state.source === 'populated' ? 'Check the output folder or generate icons.' : 'Check the input folder and add SVGs.';
        return 'No generated gallery found in the configured output folder. ' + next;
    }

    return 'Gallery resources changed. Refresh and try again.';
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
    let active: {
        generator?: { isReady: boolean; issue?: string };
        key: string;
        label: string;
        uri: vscode.Uri;
        project: IProject;
        folder: vscode.WorkspaceFolder;
    } | undefined;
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

    const needsSetup = () => {
        return !!active && vscode.workspace.isTrusted && !active.generator?.isReady;
    };

    const visibilityOf = (view: vscode.WebviewPanel | vscode.WebviewView) => {
        return galleryVisibility(view === sidebar, view.visible, !!panel?.visible && section === 'gallery');
    };

    const sync = (view: vscode.WebviewPanel | vscode.WebviewView) => {
        const state: IViewState = {
            projectId, label: active?.label, configPath: active?.uri.fsPath,
            needsSetup: needsSetup(), generatorIssue: active?.generator?.issue, hasVisibleSidebar: !!sidebar?.visible,
            query, notice, epoch, settingsRevision, editorRevision, section, hasDraft,
            isBusy: !!operation, isTrusted: vscode.workspace.isTrusted,
            incoming: view === panel ? incoming : undefined,
            ...visibilityOf(view)
        };
        void view.webview.postMessage({ type: 'state', state });
    };

    const update = () => {
        void vscode.commands.executeCommand('setContext', 'reSvg.hasProject', !!active);
        void vscode.commands.executeCommand('setContext', 'reSvg.needsSetup', needsSetup());
        void vscode.commands.executeCommand('setContext', 'reSvg.locked', !!operation || hasDraft);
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

    const perform = async <T>(message: string, work: (signal: AbortSignal) => Promise<T>) => {
        if (operation) {
            throw new Error('A project operation is already running.');
        }
        const task = new AbortController();
        operation = task;
        update();
        try {
            return await vscode.window.withProgress(
                { location: vscode.ProgressLocation.Notification, title: 'Re Svg — ' + message, cancellable: false },
                () => { return work(task.signal); }
            );
        } finally {
            operation = undefined;
            update();
        }
    };

    let generatorCheck = 0;
    const checkGenerator = async () => {
        const request = ++generatorCheck;
        const selected = active;
        if (!selected || !vscode.workspace.isTrusted) {
            return;
        }
        let issue: string | undefined;
        try {
            await requireGenerator(selected.folder.uri.fsPath, dirname(selected.uri.fsPath));
        } catch (error) {
            issue = error instanceof Error ? error.message : String(error);
        }
        if (request === generatorCheck && selected === active) {
            selected.generator = { isReady: issue === undefined, issue };
            if (issue && !hasDraft) {
                section = 'gallery';
                incoming = undefined;
                reviewed = undefined;
            }
            update();
        }
    };

    const refreshGallery = () => {
        void checkGenerator();
        // Invalidate the clipboard snapshot before either view requests fresh icons.
        controller.select(active?.project);
        epoch++;
        update();
    };

    const action = async (request: Record<string, unknown>, isEditor: boolean) => {
        const selected = active;
        if (!selected) {
            throw new Error('Select a project first.');
        }
        if (needsSetup()) {
            throw new Error(selected.generator?.issue ?? 'Checking the local Re Svg installation.');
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
        if (type !== 'generate' && type !== 'import' && type !== 'save') {
            throw new Error('Invalid project action.');
        }
        const progress = {
            generate: 'Generating icons…',
            import: 'Importing SVGs and generating icons…',
            save: 'Saving project settings…'
        };
        const result = await perform(progress[type], async signal => {
            const check = () => { signal.throwIfAborted(); target.check(); };
            return projectAction({ ...target, check }, request, signal);
        });
        // Only a sidebar save should reload the clean form. A form's own save
        // already accepts the new version and should keep its confirmation visible.
        if (type === 'save' && !isEditor && !hasDraft) {
            editorRevision++;
        }
        reviewed = undefined;
        refreshGallery();
        if (type === 'save' && isEditor && selected === active && result && typeof result === 'object' &&
            'version' in result && 'generationChanged' in result && result.generationChanged) {
            // Let the form receive the save response and clear its draft before the user decides.
            void report(async () => {
                const choice = await vscode.window.showInformationMessage(
                    `Generation settings saved for ${selected.label}. Regenerate icons now?`, 'Generate Icons'
                );
                if (!choice || selected !== active) {
                    return;
                }
                ensureReady();
                await action({ type: 'generate', version: result.version }, false);
            });
        }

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

            if (request.projectId !== projectId) {
                return;
            }
            if (!view.visible && request.type !== 'draft') {
                if (typeof request.id === 'string') {
                    await webview.postMessage({ id: request.id, error: 'View hidden. Retry when visible.' });
                }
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
            if (type === 'refresh' || type === 'setup' || type === 'add' || type === 'select' || type === 'open' || type === 'settings') {
                await report(async () => {
                    ensureReady();
                    if (type === 'refresh' && active) {
                        refreshGallery();
                    } else if (type === 'setup') {
                        const app = active && needsSetup() ? vscode.Uri.file(dirname(active.uri.fsPath)) : undefined;
                        await setup(app);
                    } else if (type === 'add') {
                        await add();
                    } else if (type === 'settings') {
                        openSettings();
                    } else if (type === 'select') {
                        await choose('select');
                    } else {
                        await openGallery();
                    }
                });
                return;
            }

            const canBrowse = () => { return isCurrent() && !needsSetup() && visibilityOf(view).canBrowse; };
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
                        await webview.postMessage({ id: request.id, error: 'Gallery moved to another view.' });
                        return;
                    }
                    // Manual refresh in either view must also replace the sidebar's saved version.
                    if (type === 'load') {
                        void checkGenerator();
                    }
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
            if (!panel.active) {
                panel.reveal();
            }
        } else {
            panel = vscode.window.createWebviewPanel('reSvg.gallery', 'Re Svg', vscode.window.activeTextEditor?.viewColumn ?? vscode.ViewColumn.One, { ...options, retainContextWhenHidden: true });
            panel.iconPath = {
                light: vscode.Uri.joinPath(context.extensionUri, 'assets', 'tab-light.svg'),
                dark: vscode.Uri.joinPath(context.extensionUri, 'assets', 'tab-dark.svg')
            };
            connect(panel);
        }
        update();
    };

    const openSettings = () => {
        ensureReady();
        if (!active || !vscode.workspace.isTrusted) {
            throw new Error('Select a trusted local project.');
        }
        if (needsSetup()) {
            showEditor();
            return;
        }
        section = 'settings';
        showEditor();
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
            const label = basename(dirname(uri.fsPath));
            return { key: uri.toString(), label, description: uri.fsPath, uri };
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
                ? missingConfigMessage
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
        const placeHolder = active ? 'Switch to another Re Svg project' : 'Select a Re Svg project';
        const choice = shouldPick ? await vscode.window.showQuickPick(choices, { placeHolder, matchOnDescription: true }) : preferred;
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

        await checkGenerator();
        if (attempt !== selection) {
            return;
        }
        if (action === 'open' || (!panel?.visible && !sidebar?.visible && action === 'select')) {
            section = 'gallery';
            showEditor();
        } else {
            update();
        }
    };

    const openGallery = async () => {
        ensureReady();
        if (!active) {
            await choose('open');
            return;
        }
        section = 'gallery';
        showEditor();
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
        if (needsSetup()) {
            showEditor();
            return;
        }
        const previousPanel = panel;
        await requireGenerator(selected.folder.uri.fsPath, dirname(selected.uri.fsPath));
        if (selected !== active) {
            return;
        }
        const batch = await selectedFiles(files);
        if (batch && selected === active && (!previousPanel || previousPanel === panel)) {
            ensureReady();
            incoming = batch;
            section = 'gallery';
            showEditor();
        }
    };

    const setup = async (app?: vscode.Uri) => {
        ensureReady();
        const result = await perform('Setting up project…', async signal => {
            const check = () => {
                signal.throwIfAborted();
                if (!vscode.workspace.isTrusted) {
                    throw new Error('Trust this workspace before setup.');
                }
            };
            check();
            return setupProject(signal, check, app);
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
        vscode.workspace.onDidGrantWorkspaceTrust(() => {
            update();
            void checkGenerator();
        }),
        vscode.workspace.onDidChangeWorkspaceFolders(() => {
            operation?.abort();
            if (!hasDraft && !operation) {
                void report(() => { return choose('discover'); });
            }
        }),
        vscode.commands.registerCommand('reSvg.refresh', () => { return report(async () => {
            ensureReady();
            if (active) {
                refreshGallery();
            }
        }); }),
        vscode.commands.registerCommand('reSvg.settings', () => { return report(async () => { openSettings(); }); }),
        vscode.commands.registerCommand('reSvg.setup', () => { return report(setup); }),
        vscode.commands.registerCommand('reSvg.generate', () => { return report(async () => {
            if (!active) {
                await choose('open');
            }
            if (active && !needsSetup()) {
                await action({ type: 'generate' }, false);
            }
        }); }),
        vscode.commands.registerCommand('reSvg.addIcons', (file?: vscode.Uri, files?: vscode.Uri[]) => {
            // View title commands can supply a view context instead of an Explorer URI.
            const single = file instanceof vscode.Uri ? [file] : undefined;
            return report(() => { return add(files?.length ? files : single); });
        }),
        vscode.commands.registerCommand('reSvg.openGallery', () => { return report(openGallery); }),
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
