// A thick progress bar whose fill springs to its width (Motion).

import { motion } from 'motion/react';

interface Props {
  percent: number;
  label: string;
  /** Adds progressbar semantics when the bar reports real progress. */
  progress?: boolean;
}

export function Meter({ percent, label, progress = false }: Props) {
  const pct = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div
      className="meter"
      role={progress ? 'progressbar' : undefined}
      aria-valuemin={progress ? 0 : undefined}
      aria-valuemax={progress ? 100 : undefined}
      aria-valuenow={progress ? pct : undefined}
      aria-label={progress ? label : undefined}
    >
      <motion.span
        className={`meter-fill${pct === 0 ? ' empty' : ''}`}
        initial={false}
        animate={{ width: `${pct}%` }}
        transition={{ type: 'spring', stiffness: 90, damping: 18 }}
      />
      <em>{label}</em>
    </div>
  );
}
