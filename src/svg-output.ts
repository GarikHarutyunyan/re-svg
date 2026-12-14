import { realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

export const assertSvgOutputSafe = async (inputDir: string, outputDir: string, fontTypes: readonly string[]) => {
    if (!fontTypes.includes('svg')) {
        return;
    }

    const input = await realpath(inputDir);
    let existing = resolve(outputDir);
    const suffix: string[] = [];
    while (true) {
        try {
            existing = await realpath(existing);
            break;
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
                throw error;
            }

            const parent = resolve(existing, '..');
            suffix.unshift(relative(parent, existing));
            existing = parent;
        }
    }
    const location = relative(input, resolve(existing, ...suffix));

    if (!isAbsolute(location) && location !== '..' && !location.startsWith('..' + sep)) {
        throw new Error('SVG font output must be outside the SVG input folder to preserve source files.');
    }
};
