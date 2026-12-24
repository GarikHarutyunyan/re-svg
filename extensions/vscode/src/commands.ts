import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { delimiter, dirname, isAbsolute, join } from 'node:path';

import { localPackage, workspacePath } from './project-state';
import { loadSettings, validateSettings, type ITarget } from './project-tools';

export const managers = ['npm', 'pnpm', 'yarn', 'bun'] as const;
export type Manager = typeof managers[number];

export const installArgs = (manager: Manager) => {
    return [manager === 'npm' ? 'install' : 'add', 're-svg-pack@1.0.0', manager === 'npm' ? '--save-exact' : '--exact'];
};

const executable = (name: string) => {
    const file = process.platform === 'win32' ? name + '.exe' : name;
    for (const dir of (process.env.PATH ?? '').split(delimiter)) {
        if (isAbsolute(dir) && existsSync(join(dir, file))) {
            return join(dir, file);
        }
    }
    throw new Error('Install ' + name + ' and restart VS Code.');
};

export const run = async (cwd: string, command: string, args: string[], signal?: AbortSignal) => {
    signal?.throwIfAborted();
    return new Promise<string>((resolve, reject) => {
        const child = spawn(command, args, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
        let output = '';
        const append = (chunk: Buffer) => { output = (output + chunk.toString()).slice(-4000); };
        child.stdout.on('data', append);
        child.stderr.on('data', append);
        let stopped = false;
        const cancel = () => {
            stopped = true;
            child.kill('SIGKILL');
        };
        const timer = signal && setTimeout(cancel, 120000);
        signal?.addEventListener('abort', cancel, { once: true });
        child.on('error', reject);
        child.once('close', code => {
            clearTimeout(timer);
            signal?.removeEventListener('abort', cancel);
            if (stopped) {
                reject(new Error('Command interrupted or timed out. Check files before retrying.'));
            } else if (code !== 0) {
                reject(new Error(output.trim() || 'Command failed with exit code ' + code));
            } else {
                resolve(output);
            }
        });
    });
};

export const install = async (cwd: string, manager: Manager, signal: AbortSignal) => {
    const args = installArgs(manager);
    if (process.platform !== 'win32' || manager === 'bun') {
        return run(cwd, executable(manager), args, signal);
    }
    // npm and Corepack ship JavaScript entry points beside their Windows shims.
    const node = executable('node');
    const entries = ['npm/bin/npm-cli.js', 'pnpm/bin/pnpm.cjs', 'yarn/bin/yarn.js', 'corepack/dist/' + manager + '.js'];
    for (const dir of (process.env.PATH ?? '').split(delimiter).filter(isAbsolute)) {
        for (const entry of entries.filter(value => { return value.startsWith(manager + '/') || value.startsWith('corepack/'); })) {
            const cli = join(dir, 'node_modules', entry);
            if (existsSync(cli)) {
                return run(cwd, node, [cli, ...args], signal);
            }
        }
    }
    throw new Error('Install ' + manager + ' or run the displayed installation command manually.');
};

export const generate = async (target: ITarget, signal: AbortSignal, version?: string) => {
    const cwd = dirname(target.path);
    const file = await loadSettings(target, version);
    await validateSettings(target, file.contents);
    const pkg = await localPackage(target.root, cwd);
    if (pkg.status !== 'compatible') {
        throw new Error('Run Set Up Project to install re-svg-pack@1.0.0.');
    }
    const cli = await workspacePath(target.root, pkg.cli);
    const node = executable('node');
    const major = await run(cwd, node, ['-p', 'process.versions.node.split(".")[0]'], signal);
    if (!(Number(major) >= 22)) {
        throw new Error('Generation requires Node.js 22 or newer.');
    }
    await loadSettings(target, file.version);
    // Once the generator starts, only it can safely finish publication and release
    // its locks. Cancellation and timeouts still apply to the preflight checks.
    signal.throwIfAborted();
    await run(cwd, node, [cli, '--config', target.path]);
};
