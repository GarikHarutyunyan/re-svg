import { useState, type ChangeEvent } from 'react';

import { useGallery } from '../GalleryApp/useGallery';
import { IconGrid } from '../IconGrid/IconGrid';
import { filterIconIds } from './filter-icon-ids';

import type { IReadOnlyGalleryHost } from '../gallery-host';

import styles from './ReadOnlyGallery.module.css';

interface IReadOnlyGalleryProps { host: IReadOnlyGalleryHost; }

export const ReadOnlyGallery = ({ host }: IReadOnlyGalleryProps) => {
    const { data, family, icons: ids, copy, feedback, error, refresh } = useGallery(host);
    const [query, setQuery] = useState('');

    const handleSearch = (event: ChangeEvent<HTMLInputElement>) => { setQuery(event.currentTarget.value); };
    const handleClear = () => { setQuery(''); };

    if (!data) {
        const message = error || 'Loading gallery…';

        return <p role="status">{message} <button onClick={refresh}>Retry</button></p>;
    }

    const icons = filterIconIds(ids, query);
    const summary = `${icons.length} of ${ids.length} icons`;
    const hasNoResults = icons.length === 0;
    const hasQuery = query.length > 0;

    return <section className={styles.Gallery} aria-label="Generated icons">
        <div className={styles.Toolbar}>
            <label>Search icon IDs <input type="search" value={query} onChange={handleSearch}/></label>
            {hasQuery && <button onClick={handleClear}>Clear search</button>}
            <button onClick={refresh}>Refresh</button>
        </div>
        <p role="status">{summary}</p>
        <p aria-live="polite">{feedback}</p>
        {error && <p role="alert">{error}</p>}
        {data.fontWarning && <p role="alert">{data.fontWarning}</p>}
        {hasNoResults && <p>No matching icons. Clear search or generate assets with the project CLI.</p>}
        <IconGrid icons={icons} onCopy={copy} codepoints={data.state.codepoints} family={family}/>
    </section>;
};
