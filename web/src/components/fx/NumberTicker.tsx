// A number that rolls to its new value on a spring (Motion).
// Hand-written equivalent of the "number ticker" found in Magic UI.

import { useMotionValue, useMotionValueEvent, useReducedMotion, useSpring } from 'motion/react';
import { useEffect, useState } from 'react';

export function NumberTicker({ value }: { value: number }) {
  const reduce = useReducedMotion();
  const target = useMotionValue(0);
  const spring = useSpring(target, { stiffness: 140, damping: 22, mass: 0.6 });
  const [shown, setShown] = useState(0);

  useEffect(() => {
    target.set(value);
  }, [value, target]);

  useMotionValueEvent(spring, 'change', (latest) => {
    setShown(Math.round(latest));
  });

  // With reduced motion the real value is shown at once.
  return <span className="ticker">{reduce ? value : shown}</span>;
}
