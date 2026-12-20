import { randomBytes } from 'node:crypto';

import * as vscode from 'vscode';

import { readLocalGallery } from './read-gallery';
import { iconClipboardText } from '../../../src/gallery/gallery-copy';

import type { IGalleryData } from '../../../src/gallery/GalleryApp/GalleryApp.types';

export const activate = (context: vscode.ExtensionContext) => {
    const panels = new Map<string, vscode.WebviewPanel>();
    const command = vscode.commands.registerCommand('reSvg.openGallery', async () => {
        const configs = await vscode.workspace.findFiles('**/re-svg.config.json', '**/{node_modules,.git}/**', 100);

        if (!configs.length) {
            void vscode.window.showInformationMessage('No re-svg.config.json found. Configure and generate icons with re-svg-pack@1.0.0 first.');

            return;
        }

        const choices = configs.map(uri => { return { label: vscode.workspace.asRelativePath(uri), uri }; });
        const choice = choices.length === 1 ? choices[0] : await vscode.window.showQuickPick(choices, { placeHolder: 'Choose the app to browse' });

        if (!choice) {
            return;
        }

        const folder = vscode.workspace.getWorkspaceFolder(choice.uri);

        if (!folder || choice.uri.scheme !== 'file') {
            void vscode.window.showErrorMessage('This prototype supports local filesystem workspaces only.');

            return;
        }

        const key = choice.uri.toString();
        const existing = panels.get(key);

        if (existing) {
            existing.reveal();

            return;
        }

        const media = vscode.Uri.joinPath(context.extensionUri, 'media');
        const panel = vscode.window.createWebviewPanel('reSvg.gallery', 'Re Svg: ' + choice.label, vscode.window.activeTextEditor?.viewColumn ?? vscode.ViewColumn.One,
            { enableScripts: true, localResourceRoots: [media] });
        panels.set(key, panel);
        let snapshot: (IGalleryData & { revision: number }) | undefined;
        let revision = 0;
        let isDisposed = false;

        const listener = panel.webview.onDidReceiveMessage(async (message: unknown) => {
            if (isDisposed || !message || typeof message !== 'object') {
                return;
            }

            const request = message as Record<string, unknown>;

            if (typeof request.id !== 'string' || !request.id) {
                return;
            }

            let response: { result?: unknown; error?: string };

            try {
                let result: unknown;

                if (request.type === 'load') {
                    const current = ++revision;
                    const next = await readLocalGallery(folder.uri.fsPath, choice.uri.fsPath);

                    if (isDisposed) {
                        return;
                    }

                    if (current !== revision) {
                        throw new Error('Gallery refresh superseded. Retry.');
                    }

                    snapshot = { ...next, revision: current };
                    result = snapshot;
                } else if (request.type === 'copy' && snapshot) {
                    if (request.revision !== snapshot.revision) {
                        throw new Error('The gallery changed. Refresh before copying.');
                    }

                    const text = iconClipboardText(snapshot, request.iconId);
                    await vscode.env.clipboard.writeText(text);
                    result = text;
                } else {
                    throw new Error('Unsupported gallery request.');
                }

                response = { result };
            } catch (error) {
                response = { error: error instanceof Error ? error.message : String(error) };
            }

            if (!isDisposed) {
                await panel.webview.postMessage({ id: request.id, ...response });
            }
        });
        panel.onDidDispose(() => {
            isDisposed = true;
            panels.delete(key);
            listener.dispose();
        });
        context.subscriptions.push(panel);
        const nonce = randomBytes(16).toString('hex');
        const script = panel.webview.asWebviewUri(vscode.Uri.joinPath(media, 'gallery.js'));
        const css = panel.webview.asWebviewUri(vscode.Uri.joinPath(media, 'gallery.css'));
        panel.webview.html = `<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; font-src data:; style-src ${panel.webview.cspSource}; script-src 'nonce-${nonce}';"><link rel="stylesheet" href="${css}"></head><body><div id="gallery"></div><script nonce="${nonce}" src="${script}"></script></body></html>`;
    });
    context.subscriptions.push(command);
};
