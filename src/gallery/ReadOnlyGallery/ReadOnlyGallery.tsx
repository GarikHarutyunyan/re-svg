import { useState, type ChangeEvent } from 'react';

import { Icon } from '../../react';
import { galleryCopyText } from '../gallery-copy';
import { useGallery } from '../GalleryApp/useGallery';
import { IconGrid } from '../IconGrid/IconGrid';
import { filterIconIds } from './filter-icon-ids';

import type { IReadOnlyGalleryHost } from '../gallery-host';

import styles from './ReadOnlyGallery.module.css';

interface IReadOnlyGalleryProps { host: IReadOnlyGalleryHost; }

export const ReadOnlyGallery = ({ host }: IReadOnlyGalleryProps) => {
    const { data, family, error, refresh } = useGallery(host);
    const [query, setQuery] = useState('');
    const [feedback, setFeedback] = useState('');

    const handleSearch = (event: ChangeEvent<HTMLInputElement>) => { setQuery(event.currentTarget.value); };
    const handleClear = () => { setQuery(''); };

    if (!data) {
        const message = error || 'Loading gallery…';

        return <p role="status">{message} <button onClick={refresh}>Retry</button></p>;
    }

    const ids = Object.keys(data.state.codepoints).sort((a, b) => {
        return (data.state.batches[b] ?? 0) - (data.state.batches[a] ?? 0) || a.localeCompare(b);
    });
    const icons = filterIconIds(ids, query);
    const summary = `${icons.length} of ${ids.length} icons`;
    const hasNoResults = icons.length === 0;
    const hasQuery = query.length > 0;
    const copy = async (id: string) => {
        const text = galleryCopyText(id, data.copyMode, data.iconNames, data.componentName);

        try {
            await host.copyText(text);
            setFeedback(`Copied ${text}`);
        } catch {
            setFeedback(`Could not copy ${id}`);
        }
    };
    const renderIcon = (id: string) => {
        return family && <Icon iconName={id} codepoints={data.state.codepoints} fontFamily={family}/>;
    };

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
        <IconGrid icons={icons} onCopy={copy} renderIcon={renderIcon}/>
    </section>;
};
