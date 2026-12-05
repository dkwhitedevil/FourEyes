// A card that leans toward the pointer and carries a soft spotlight (Motion springs).
// Hand-written equivalent of the 3D card in Aceternity UI and the spotlight card in React Bits.

import { motion, useReducedMotion, useSpring } from 'motion/react';
import { useRef, type PointerEvent, type ReactNode } from 'react';

interface Props {
  className?: string;
  children: ReactNode;
}

export function TiltCard({ className = '', children }: Props) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const rotateX = useSpring(0, { stiffness: 240, damping: 20 });
  const rotateY = useSpring(0, { stiffness: 240, damping: 20 });

  function onMove(e: PointerEvent<HTMLElement>) {
    const el = ref.current;
    if (!el || reduce || e.pointerType === 'touch') return;
    const box = el.getBoundingClientRect();
    const px = (e.clientX - box.left) / box.width;
    const py = (e.clientY - box.top) / box.height;
    rotateY.set((px - 0.5) * 9);
    rotateX.set((0.5 - py) * 7);
    el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
  }

  function onLeave() {
    rotateX.set(0);
    rotateY.set(0);
  }

  return (
    <motion.article
      ref={ref}
      className={`tilt ${className}`}
      style={{ rotateX, rotateY, transformPerspective: 900 }}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      {children}
      <span className="tilt-spot" aria-hidden="true" />
    </motion.article>
  );
}
