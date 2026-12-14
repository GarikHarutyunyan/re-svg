import slugify from 'slugify';

export function iconId({ relativeFilePath }: {
    relativeFilePath: string;
}): string {
    return slugify(relativeFilePath.replace(/\.[^.\\/]+$/, '').replace(/[/\\.]+/g, '-'), {
        replacement: '-',
        remove: /['"\x60]/g
    });
}
