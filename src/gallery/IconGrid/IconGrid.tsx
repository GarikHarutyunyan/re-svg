import clsx from 'clsx';
import type { MouseEvent } from 'react';

import { Icon } from '../../react';

import styles from './IconGrid.module.css';

interface IIconGridProps {
    icons: readonly string[];
    isCompact?: boolean;
    isAddDisabled?: boolean;
    onAdd?: () => void;
    onCopy: (id: string) => void;
    codepoints: Readonly<Record<string, number>>;
    family?: string;
}

export const IconGrid = ({ icons, isCompact, isAddDisabled, onAdd, onCopy, codepoints, family }: IIconGridProps) => {
    const handleCopy = (event: MouseEvent<HTMLButtonElement>) => {
        const id = event.currentTarget.dataset.icon;

        if (id !== undefined) {
            onCopy(id);
        }
    };

    const gridClassName = clsx(styles.IconGrid, isCompact && styles.Compact, isCompact === false && styles.Editor);
    const addClassName = clsx(styles.IconTile, styles.AddTile);
    const canAdd = Boolean(onAdd);
    const tiles = icons.map(id => {
        const title = `Copy ${id}`;
        const glyph = family && <Icon iconName={id} codepoints={codepoints} fontFamily={family}/>;

        return (<button className={styles.IconTile} key={id} type="button" data-icon={id} onClick={handleCopy} title={title}>
          <span className={styles.Glyph} aria-hidden="true">{glyph}</span>
          <span>{id}</span>
        </button>);
    });

    return (<div className={gridClassName}>
      {canAdd && <button className={addClassName} type="button" disabled={isAddDisabled} aria-label="Add SVG icons" onClick={onAdd}>
        <span className={styles.Glyph} aria-hidden="true">+</span>
        <span>Add SVGs</span>
      </button>}
      {tiles}
    </div>);
};
