import { readFile, stat } from 'node:fs/promises';
import { basename, dirname, relative } from 'node:path';
import * as vscode from 'vscode';

import { requireGenerator } from './project-state';
import { generate } from './commands';
import { checkPath, importBatch, loadSettings, reviewBatch, saveSettings, type ITarget } from './project-tools';

export const selectedFiles = async (files?: readonly vscode.Uri[]) => {
    const selected = files ?? await vscode.window.showOpenDialog({
        canSelectMany: true, filters: { 'SVG icons': ['svg'] }, openLabel: 'Review SVGs'
    });
    if (!selected?.length) {
        return;
    }
    if (selected.length > 100) {
        throw new Error('Select up to 100 SVG files.');
    }
    let total = 0;
    const uploads = [];
    for (const uri of selected) {
        const original = basename(uri.fsPath);
        if (uri.scheme !== 'file' || !/\.svg$/i.test(original)) {
            throw new Error('Select local SVG files.');
        }
        const info = await stat(uri.fsPath);
        total += info.size;
        if (!info.isFile() || total > 4 * 1024 * 1024) {
            throw new Error('Select files totaling at most 4 MB.');
        }
        uploads.push({ original, name: original.slice(0, -4), svg: await readFile(uri.fsPath, 'utf8') });
    }
    return uploads;
};

export const projectAction = async (target: ITarget, message: Record<string, unknown>, signal: AbortSignal) => {
    target.check();
    const { type, version, contents, uploads } = message;
    switch (type) {
        case 'config':
            return loadSettings(target);
        case 'directory': {
            const folder = await vscode.window.showOpenDialog({ canSelectFiles: false, canSelectFolders: true,
                canSelectMany: false, defaultUri: vscode.Uri.file(dirname(target.path)) });
            if (!folder?.length) {
                return;
            }
            await checkPath(target.root, folder[0].fsPath);
            return relative(dirname(target.path), folder[0].fsPath) || '.';
        }
        case 'review':
            return reviewBatch(target, uploads);
        case 'generate':
            return generate(target, signal, typeof version === 'string' ? version : undefined);
        case 'save':
            if (typeof contents === 'string' && typeof version === 'string') {
                await requireGenerator(target.root, dirname(target.path));
                target.check();
                return saveSettings(target, contents, version);
            }
            break;
        case 'import':
            if (typeof version === 'string') {
                // Check before creating any source files. Generation checks again before execution.
                await requireGenerator(target.root, dirname(target.path));
                target.check();
                return importBatch(target, uploads, version, async current => { await generate(target, signal, current); });
            }
    }
    throw new Error('Invalid project action.');
};

export const report = async (work: () => Promise<unknown>) => {
    try {
        await work();
    } catch (error) {
        void vscode.window.showErrorMessage(error instanceof Error ? error.message : String(error));
    }
};
