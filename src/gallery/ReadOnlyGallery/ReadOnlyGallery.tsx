import { useEffect, useState, type ChangeEvent } from 'react';

import { useGallery } from '../GalleryApp/useGallery';
import { IconGrid } from '../IconGrid/IconGrid';
import { filterIconIds } from './filter-icon-ids';

import type { IReadOnlyGalleryHost } from '../gallery-host';

import styles from './ReadOnlyGallery.module.css';

interface IReadOnlyGalleryProps {
    host: IReadOnlyGalleryHost;
    initialQuery: string;
    onSearch: (query: string) => void;
    isCompact: boolean;
    onAdd?: () => void;
    isAddDisabled: boolean;
}

export const ReadOnlyGallery = ({ host, initialQuery, onSearch, isCompact, onAdd, isAddDisabled }: IReadOnlyGalleryProps) => {
    const { data, family, icons: ids, copy, feedback, confirmation, error, refresh } = useGallery(host);
    const [query, setQuery] = useState(initialQuery);
    const [dismissed, setDismissed] = useState(0);

    useEffect(() => {
        if (confirmation) {
            const timer = window.setTimeout(() => { setDismissed(confirmation.sequence); }, 2000);
            return () => { window.clearTimeout(timer); };
        }
    }, [confirmation]);

    const search = (value: string) => {
        setQuery(value);
        onSearch(value);
    };
    const handleSearch = (event: ChangeEvent<HTMLInputElement>) => { search(event.currentTarget.value); };
    const icons = filterIconIds(ids, query, isCompact);
    const hasQuery = !!query.trim();
    const isRecent = !hasQuery && icons.length < ids.length;
    const total = ids.length === 1 ? '1 icon' : `${ids.length} icons`;
    let count = total;
    if (!data) {
        count = error ? 'Gallery unavailable' : 'Loading icons…';
    } else if (isRecent) {
        count = `Latest ${icons.length} of ${total}`;
    } else if (hasQuery) {
        count = `${icons.length} of ${total}`;
    }
    const isConfirming = confirmation && confirmation.sequence !== dismissed;
    const summary = isConfirming ? `Copied ${confirmation.id}` : count;
    // Replace the live region's child so repeating the same copy is announced.
    const summaryKey = isConfirming ? confirmation.sequence : 'count';
    const copyError = !confirmation && feedback;
    const hasNoResults = !!data && icons.length === 0;
    const emptyText = hasQuery ? 'No matching icons. Try another search.' : 'No generated icons yet.';

    const className = isCompact ? styles.Compact : styles.Gallery;

    return <section className={className} aria-label="Generated icons">
        <div className={styles.Toolbar}>
            <label>Search icon IDs <input type="search" value={query} onChange={handleSearch}/></label>
        </div>
        <p className={styles.Summary} role="status" aria-atomic="true" title={summary}>
            <span key={summaryKey}>{summary}</span>
        </p>
        {copyError && <p role="alert">{copyError}</p>}
        {error && <p role="alert">{error} <button type="button" onClick={refresh}>Retry</button></p>}
        {data?.fontWarning && <p role="alert">{data.fontWarning}</p>}
        {hasNoResults && <p>{emptyText}</p>}
        <IconGrid onAdd={onAdd} isAddDisabled={isAddDisabled} isCompact={isCompact} icons={icons} onCopy={copy}
            codepoints={data?.state.codepoints ?? {}} family={family}/>
    </section>;
};
