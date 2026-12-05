// Short messages in the corner. They slide in, and the stack closes up when one leaves (Motion).

import { AnimatePresence, motion } from 'motion/react';
import type { ToastItem } from '../types';

export function Toasts({ items, onDismiss }: { items: ToastItem[]; onDismiss: (id: number) => void }) {
  return (
    <div className="toasts" role="status" aria-live="polite">
      <AnimatePresence initial={false}>
        {items.map((item) => (
          <motion.button
            key={item.id}
            type="button"
            layout
            className={`toast toast-m${item.bad ? ' bad' : ''}`}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 40 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={() => onDismiss(item.id)}
            title="Dismiss"
          >
            {item.message}
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}
