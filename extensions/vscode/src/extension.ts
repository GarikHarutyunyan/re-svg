import { randomBytes } from 'node:crypto';

import * as vscode from 'vscode';

import { readLocalGallery } from './read-gallery';
import { createProjectController, preferredProject } from './project-controller';
import { inspectProject, workspacePath } from './project-state';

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

export const activate = (context: vscode.ExtensionContext) => {
    const controller = createProjectController(vscode.env.clipboard);
    let current: { key: string; panel: vscode.WebviewPanel } | undefined;
    let selection = 0;

    const open = async (isSwitch: boolean) => {
        const attempt = ++selection;
        const configs = await vscode.workspace.findFiles('**/re-svg.config.json', '**/{node_modules,.git}/**');
        const choices = configs.filter(uri => { return uri.scheme === 'file'; }).map(uri => {
            return { key: uri.toString(), label: vscode.workspace.asRelativePath(uri), uri };
        });

        if (attempt !== selection) {
            return;
        }

        if (!choices.length) {
            current?.panel.dispose();
            void vscode.window.showInformationMessage(vscode.workspace.workspaceFolders?.length
                ? 'No re-svg.config.json found. Configure this project with re-svg-pack@1.0.0 first.'
                : 'Open a local workspace folder first.');
            return;
        }

        const remembered = context.workspaceState.get<string>(selectionKey);
        const preferred = preferredProject(choices, remembered);
        const choice = !isSwitch && preferred ? preferred : await vscode.window.showQuickPick(choices, {
            placeHolder: remembered && !preferred ? 'Previous project unavailable. Choose a project' : 'Choose the app to browse'
        });

        if (!choice || attempt !== selection) {
            return;
        }

        const folder = vscode.workspace.getWorkspaceFolder(choice.uri);
        if (!folder) {
            return;
        }

        const root = folder.uri.fsPath;
        const path = choice.uri.fsPath;
        const project = {
            isAvailable: async () => {
                try {
                    await workspacePath(root, path);
                    return vscode.workspace.getWorkspaceFolder(choice.uri)?.uri.toString() === folder.uri.toString();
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

        const isAvailable = await project.isAvailable();
        if (attempt !== selection) {
            return;
        }

        if (!isAvailable) {
            void vscode.window.showErrorMessage('Select an available re-svg.config.json inside this workspace.');
            return;
        }

        if ((isSwitch || !preferred) && choice.key !== remembered) {
            await context.workspaceState.update(selectionKey, choice.key);
            if (attempt !== selection) {
                return;
            }
        }

        if (current?.key === choice.key) {
            current.panel.reveal();
            return;
        }

        current?.panel.dispose();
        const media = vscode.Uri.joinPath(context.extensionUri, 'media');
        const panel = vscode.window.createWebviewPanel('reSvg.gallery', 'Re Svg: ' + choice.label, vscode.window.activeTextEditor?.viewColumn ?? vscode.ViewColumn.One,
            { enableScripts: true, localResourceRoots: [media] });
        current = { key: choice.key, panel };
        controller.select(project);

        const listener = panel.webview.onDidReceiveMessage(async (message: unknown) => {
            if (current?.panel !== panel || !message || typeof message !== 'object') {
                return;
            }

            const request = message as Record<string, unknown>;

            if (typeof request.id !== 'string' || !request.id) {
                return;
            }

            let response: { result?: unknown; error?: string };

            try {
                response = { result: await controller.request(project, request) };
            } catch (error) {
                response = { error: error instanceof Error ? error.message : String(error) };
            }

            if (current?.panel === panel) {
                await panel.webview.postMessage({ id: request.id, ...response });
            }
        });
        panel.onDidDispose(() => {
            if (current?.panel === panel) {
                current = undefined;
                controller.select();
            }
            listener.dispose();
        });
        const nonce = randomBytes(16).toString('hex');
        const script = panel.webview.asWebviewUri(vscode.Uri.joinPath(media, 'gallery.js'));
        const css = panel.webview.asWebviewUri(vscode.Uri.joinPath(media, 'gallery.css'));
        panel.webview.html = `<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; font-src data:; style-src ${panel.webview.cspSource}; script-src 'nonce-${nonce}';"><link rel="stylesheet" href="${css}"></head><body><div id="gallery"></div><script nonce="${nonce}" src="${script}"></script></body></html>`;
    };

    context.subscriptions.push(
        vscode.commands.registerCommand('reSvg.openGallery', () => { return open(false); }),
        vscode.commands.registerCommand('reSvg.selectProject', () => { return open(true); }),
        { dispose: () => {
            selection++;
            current?.panel.dispose();
        } }
    );
};
