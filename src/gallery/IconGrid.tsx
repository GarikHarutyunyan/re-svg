import type { ReactNode } from 'react';

interface IconGridProps {
  icons: readonly string[];
  onAdd: () => void;
  onCopy: (id: string) => void;
  renderIcon: (id: string) => ReactNode;
}

export const IconGrid = ({ icons, onAdd, onCopy, renderIcon }: IconGridProps) => {
  return (
    <div className="icon-grid">
      <button className="icon-tile add-tile" type="button" aria-label="Add SVG icons" onClick={onAdd}>
        <span className="glyph" aria-hidden="true">+</span>
        <span>Add SVGs</span>
      </button>
      {icons.map(id => (
        <button className="icon-tile" key={id} type="button" onClick={() => onCopy(id)} title={`Copy ${id}`}>
          <span className="glyph" aria-hidden="true">{renderIcon(id)}</span>
          <span>{id}</span>
        </button>
      ))}
    </div>
  );
};
