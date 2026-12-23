import { iconClipboardText } from '../../../src/gallery/gallery-copy';

import type { IGalleryData } from '../../../src/gallery/GalleryApp/GalleryApp.types';

export const copyIcon = async (
    snapshot: IGalleryData & { revision: number },
    request: Record<string, unknown>,
    clipboard: { writeText(text: string): PromiseLike<void> }
) => {
    if (request.revision !== snapshot.revision) {
        return { code: 'stale-copy' } as const;
    }

    const text = iconClipboardText(snapshot, request.iconId);
    await clipboard.writeText(text);
    return text;
};
