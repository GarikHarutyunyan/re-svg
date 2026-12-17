import { validateFormats } from '../../config/generation-config';

import type { IConfigDraft } from './ConfigEditor.types';

export const parseEditorConfig = (contents: string): IConfigDraft => {
    const draft = JSON.parse(contents.replace(/^\uFEFF/, '')) as IConfigDraft;

    for (const value of [draft, draft?.react, draft?.gallery]) {
        if (value !== undefined && (!value || typeof value !== 'object' || Array.isArray(value))) {
            throw new Error('Config, react and gallery must be JSON objects.');
        }
    }

    validateFormats(draft);
    return draft;
};
