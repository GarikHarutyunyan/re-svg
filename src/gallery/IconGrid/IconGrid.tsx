import styles from '../gallery.module.css';

import type { MouseEvent, ReactNode } from 'react';

interface IIconGridProps {
    icons: readonly string[];
    onAdd: () => void;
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

    return (<div className={styles['icon-grid']}>
      <button className={[styles['icon-tile'], styles['add-tile']].join(' ')} type="button" aria-label="Add SVG icons" onClick={onAdd}>
        <span className={styles['glyph']} aria-hidden="true">+</span>
        <span>Add SVGs</span>
      </button>
      {icons.map(id => {
            return (<button className={styles['icon-tile']} key={id} type="button" data-icon={id} onClick={handleCopy} title={`Copy ${id}`}>
          <span className={styles['glyph']} aria-hidden="true">{renderIcon(id)}</span>
          <span>{id}</span>
        </button>);
        })}
    </div>);
};
