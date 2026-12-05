// The eye is the one image this whole product is built around.
//   Eye     the small one in every board row. It pops when its state changes.
//   BigEye  the large one in the hero. Its pupil follows the pointer (Motion springs).

import { motion, useAnimationControls, useReducedMotion, useSpring } from 'motion/react';
import { useEffect, useRef } from 'react';
import type { LaneState } from '../../types';

export function Eye({ cls, state }: { cls: string; state: LaneState }) {
  const controls = useAnimationControls();
  const reduce = useReducedMotion();
  const previous = useRef(state);

  useEffect(() => {
    if (previous.current === state) return;
    previous.current = state;
    if (reduce) return;
    void controls.start({
      scale: [0.4, 1.18, 1],
      transition: { duration: 0.38, times: [0, 0.6, 1], ease: 'easeOut' },
    });
  }, [state, controls, reduce]);

  return (
    <motion.span
      className={`eye ${cls}${state === 'shut' ? '' : ` ${state}`}`}
      animate={controls}
      aria-hidden="true"
    />
  );
}

interface BigEyeProps {
  cls: string;
  state: LaneState;
  name: string;
  caption: string;
}

export function BigEye({ cls, state, name, caption }: BigEyeProps) {
  const ball = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  const x = useSpring(0, { stiffness: 260, damping: 22 });
  const y = useSpring(0, { stiffness: 260, damping: 22 });
  const follows = state === 'open' || state === 'wait';

  useEffect(() => {
    if (reduce || !follows) {
      x.set(0);
      y.set(0);
      return;
    }
    let frame = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const el = ball.current;
        if (!el) return;
        const box = el.getBoundingClientRect();
        const dx = e.clientX - (box.left + box.width / 2);
        const dy = e.clientY - (box.top + box.height / 2);
        const distance = Math.hypot(dx, dy) || 1;
        const reach = box.width * 0.19;
        const pull = Math.min(1, distance / 180);
        x.set((dx / distance) * reach * pull);
        y.set((dy / distance) * reach * pull);
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(frame);
    };
  }, [reduce, follows, x, y]);

  return (
    <div className={`bigeye-cell ${cls}`}>
      <span ref={ball} className={`bigeye ${state}`} aria-hidden="true">
        {follows ? (
          <motion.span className="bigeye-pupil" style={{ x, y }}>
            <motion.span
              className="bigeye-iris"
              animate={state === 'wait' && !reduce ? { scaleY: [1, 1, 0.12, 1] } : { scaleY: 1 }}
              transition={
                state === 'wait' && !reduce
                  ? { duration: 1.8, times: [0, 0.8, 0.9, 1], repeat: Infinity, ease: 'easeInOut' }
                  : { duration: 0.2 }
              }
            />
          </motion.span>
        ) : null}
        {state === 'shut' ? <span className="bigeye-lid" /> : null}
        {state === 'no' ? (
          <>
            <span className="bigeye-cross a" />
            <span className="bigeye-cross b" />
          </>
        ) : null}
      </span>
      <span className="bigeye-text">
        <strong>{name}</strong>
        <span>{caption}</span>
      </span>
    </div>
  );
}
