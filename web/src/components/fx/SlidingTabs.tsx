// A row of pill tabs. The dark pill slides from the old tab to the new one
// using a shared Motion layout (layoutId). Seen in Animate UI and Motion Primitives.

import { motion } from 'motion/react';
import type { ReactNode } from 'react';

export interface TabItem<T extends string> {
  id: T;
  label: ReactNode;
  count?: number;
}

interface Props<T extends string> {
  /** Must be unique on the page: it names the sliding pill. */
  name: string;
  label: string;
  items: Array<TabItem<T>>;
  value: T;
  onChange: (id: T) => void;
}

export function SlidingTabs<T extends string>({ name, label, items, value, onChange }: Props<T>) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            className="tab tab-slide"
            aria-selected={selected}
            onClick={() => onChange(item.id)}
          >
            {selected ? (
              <motion.span
                layoutId={`pill-${name}`}
                className="tab-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            ) : null}
            <span className="tab-text">
              {item.label}
              {item.count !== undefined ? <span className="count">{item.count}</span> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
