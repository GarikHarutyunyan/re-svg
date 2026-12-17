import { useEffect, useState, type FormEvent } from 'react';

import { parseEditorConfig } from './ConfigEditor.config';

import type { IConfigDraft } from './ConfigEditor.types';
import type { IConfigFile, IGalleryHost } from '../gallery-host';

export const useProjectConfig = (host: IGalleryHost) => {
    const [file, setFile] = useState<IConfigFile>();

    const [draft, setDraft] = useState<IConfigDraft>({});

    const [dirty, setDirty] = useState(false);

    const [loading, setLoading] = useState(true);

    const [saving, setSaving] = useState(false);

    const [error, setError] = useState('');

    const [status, setStatus] = useState('');

    const [reload, setReload] = useState(0);

    const accept = (result: IConfigFile) => {
        setDraft(parseEditorConfig(result.contents));
        setFile(result);
        setDirty(false);
    };

    useEffect(() => {
        const abort = new AbortController();
        setLoading(true);
        setError('');
        setStatus('');
        host.loadConfig(abort.signal).then(result => {
            if (!abort.signal.aborted) {
                accept(result);
            }
        }).catch(reason => {
            if (!abort.signal.aborted) {
                setError(reason instanceof Error ? reason.message : String(reason));
            }
        }).finally(() => {
            if (!abort.signal.aborted) {
                setLoading(false);
            }
        });

        return () => { abort.abort(); };
    }, [reload, host]);

    const save = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (!file || loading || saving || !dirty) {
            return;
        }

        setSaving(true);
        setError('');
        setStatus('');

        try {
            accept(await host.saveConfig(JSON.stringify(draft, null, 2) + '\n', file.version));
            setStatus('Config saved.');
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : String(reason));
        } finally {
            setSaving(false);
        }
    };

    const update = (next: IConfigDraft) => {
        setDraft(next);
        setDirty(true);
        setStatus('');
        setError('');
    };

    const handleReload = () => { setReload(count => { return count + 1; }); };

    return { file, draft, dirty, loading, saving, error, status, setError, save, update, handleReload };
};
