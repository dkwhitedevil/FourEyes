// Text that settles into place letter by letter when it changes.
// Hand-written equivalent of the text scramble in Motion Primitives.
// Screen readers get the final text only.

import { useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';

const POOL = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';

export function ScrambleText({ text }: { text: string }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(text);

  useEffect(() => {
    if (reduce) {
      setShown(text);
      return;
    }
    const total = 10;
    let frame = 0;
    const timer = window.setInterval(() => {
      frame += 1;
      if (frame >= total) {
        window.clearInterval(timer);
        setShown(text);
        return;
      }
      const keep = Math.floor((frame / total) * text.length);
      setShown(
        text
          .split('')
          .map((ch, i) => (i < keep || !/[A-Za-z0-9]/.test(ch) ? ch : POOL[Math.floor(Math.random() * POOL.length)]))
          .join(''),
      );
    }, 32);
    return () => window.clearInterval(timer);
  }, [text, reduce]);

  return (
    <span className="scramble">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{shown}</span>
    </span>
  );
}
