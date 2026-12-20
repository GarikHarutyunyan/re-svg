import clsx from 'clsx';
import styles from './IconGrid.module.css';

import type { MouseEvent, ReactNode } from 'react';

interface IIconGridProps {
    icons: readonly string[];
    onAdd?: () => void;
    onCopy: (id: string) => void;
    renderIcon: (id: string) => ReactNode;
}

export const IconGrid = ({ icons, onAdd, onCopy, renderIcon }: IIconGridProps) => {
    const handleCopy = (event: MouseEvent<HTMLButtonElement>) => {
        const id = event.currentTarget.dataset.icon;

        if (id !== undefined) {
            onCopy(id);
        }
    };

    const addClassName = clsx(styles.IconTile, styles.AddTile);
    const canAdd = Boolean(onAdd);
    const tiles = icons.map(id => {
        const title = `Copy ${id}`;
        const glyph = renderIcon(id);

        return (<button className={styles.IconTile} key={id} type="button" data-icon={id} onClick={handleCopy} title={title}>
          <span className={styles.Glyph} aria-hidden="true">{glyph}</span>
          <span>{id}</span>
        </button>);
    });

    return (<div className={styles.IconGrid}>
      {canAdd && <button className={addClassName} type="button" aria-label="Add SVG icons" onClick={onAdd}>
        <span className={styles.Glyph} aria-hidden="true">+</span>
        <span>Add SVGs</span>
      </button>}
      {tiles}
    </div>);
};
