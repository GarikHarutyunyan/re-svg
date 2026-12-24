import { mkdir, stat, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

import * as vscode from 'vscode';

import { readFileIfPresent } from '../../../src/generator/generated-assets';
import { install, installArgs, managers, generate, type Manager } from './commands';
import { hasSvg, localPackage } from './project-state';
import { checkPath, validateSettings, type ITarget } from './project-tools';

const managerFor = async (app: string) => {
    const manifest = await readFileIfPresent(join(app, 'package.json'));
    const declared = manifest && JSON.parse(manifest.toString()).packageManager?.split('@')[0];
    const locks: Record<Manager, string[]> = {
        npm: ['package-lock.json', 'npm-shrinkwrap.json'], yarn: ['yarn.lock'],
        pnpm: ['pnpm-lock.yaml'], bun: ['bun.lock', 'bun.lockb']
    };
    const matches: Manager[] = [];
    for (const manager of managers) {
        for (const name of locks[manager]) {
            if (declared === manager || await stat(join(app, name)).catch(() => { return undefined; })) {
                matches.push(manager);
                break;
            }
        }
    }
    if (matches.length === 1) {
        return matches[0];
    }
    const selected = await vscode.window.showQuickPick(managers, { title: 'Choose a package manager' });
    return managers.find(manager => { return manager === selected; });
};

const prompt = (title: string, value: string) => {
    return vscode.window.showInputBox({ title, value, ignoreFocusOut: true,
        validateInput: input => { return input.trim() ? undefined : 'Enter a path relative to your app.'; } });
};

const starter = async () => {
    const preset = await vscode.window.showQuickPick(['React TypeScript', 'React JavaScript', 'Font only'], { title: 'Choose generated files' });
    if (!preset) {
        return;
    }
    const inputDir = await prompt('SVG source folder', './icons');
    const outputDir = inputDir && await prompt('Generated assets folder', './src/generated/icons');
    if (!inputDir || !outputDir) {
        return;
    }
    const isReact = preset !== 'Font only';
    const componentPath = isReact && await prompt('Editable React component', './src/components/Icon.' + (preset === 'React TypeScript' ? 'tsx' : 'jsx'));
    if (isReact && !componentPath) {
        return;
    }
    const react = componentPath ? { componentPath } : undefined;
    return JSON.stringify({ inputDir, outputDir, react }, null, 2) + '\n';
};

export const setupProject = async (signal: AbortSignal, check: () => void) => {
    const folders = await vscode.window.showOpenDialog({ title: 'Select an app inside this workspace', canSelectFiles: false, canSelectFolders: true, canSelectMany: false });
    const uri = folders?.[0];
    if (!uri) {
        return;
    }
    const folder = vscode.workspace.getWorkspaceFolder(uri);
    if (!folder || uri.scheme !== 'file') {
        throw new Error('Select a local app in this workspace.');
    }
    const root = folder.uri.fsPath;
    const app = uri.fsPath;
    const path = join(app, 're-svg.config.json');
    const target: ITarget = { root, path, check: () => {
        check();
        if (vscode.workspace.getWorkspaceFolder(uri)?.uri.toString() !== folder.uri.toString() ||
            vscode.workspace.textDocuments.some(doc => { return doc.isDirty && [path, join(app, 'package.json')].includes(doc.uri.fsPath); })) {
            throw new Error('Check the workspace and save pending project edits before setup.');
        }
    } };
    target.check();
    await checkPath(root, path);
    await checkPath(root, join(app, 'package.json'));
    const existing = await readFileIfPresent(path);
    const contents = existing?.toString() ?? await starter();
    if (!contents) {
        return;
    }
    const settings = await validateSettings(target, contents);
    for (const directory of [settings.inputDir, settings.outputDir]) {
        const entry = await stat(directory).catch((error: NodeJS.ErrnoException) => {
            if (error.code !== 'ENOENT') {
                throw error;
            }
        });
        if (entry && !entry.isDirectory()) {
            throw new Error('A file already occupies the folder path ' + directory);
        }
    }
    const dependency = await localPackage(root, app);
    const details = [app, (existing ? 'Keep ' : 'Create ') + 're-svg.config.json', 'Sources: ' + settings.inputDir,
        'Generate in: ' + settings.outputDir];
    if (settings.reactComponent) {
        const wrapper = await readFileIfPresent(settings.reactComponent);
        details.push((wrapper ? 'Keep existing ' : 'Create ') + relative(app, settings.reactComponent));
    }

    let manager: Manager | undefined;
    if (dependency.status !== 'compatible') {
        manager = await managerFor(app);
        if (!manager) {
            return;
        }
        details.push('Update package.json and the lockfile using:', [manager, ...installArgs(manager)].join(' '));
    }
    details.push('Run local icon-gen --config re-svg.config.json when SVGs are available.');
    const approve = manager ? 'Install and Set Up' : 'Set Up';
    const choice = await vscode.window.showInformationMessage('Set up Re Svg?', { modal: true, detail: details.join('\n') }, approve);
    if (choice !== approve) {
        return;
    }

    const verify = async () => {
        await checkPath(root, path);
        await checkPath(root, join(app, 'package.json'));
        if ((await readFileIfPresent(path))?.toString() !== existing?.toString()) {
            throw new Error('Configuration changed. Restart setup.');
        }
        await validateSettings(target, contents);
        target.check();
    };
    await verify();
    if (manager) {
        await install(app, manager, signal);
        if ((await localPackage(root, app)).status !== 'compatible') {
            throw new Error('Check the installation. The local package must resolve to re-svg-pack 1.0.0.');
        }
        await verify();
    }
    await mkdir(settings.inputDir, { recursive: true });
    if (!existing) {
        await verify();
        await writeFile(path, contents, { flag: 'wx' });
    }
    const hasIcons = await hasSvg(settings.inputDir);
    if (hasIcons) {
        await generate(target, signal);
    }
    return { uri: vscode.Uri.file(path), hasIcons };
};
