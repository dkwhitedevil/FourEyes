// Splits a line into words so GSAP can raise them one by one.
// Hand-written equivalent of the split-text reveal in React Bits.
// The words are plain spans; the animation itself lives in the page-load timeline in App.tsx.
// Screen readers get the whole sentence once, from the hidden copy.

import { Fragment } from 'react';

interface Props {
  text: string;
  /** Class GSAP looks for. */
  wordClass?: string;
}

export function SplitText({ text, wordClass = 'split-word' }: Props) {
  const words = text.split(' ');
  return (
    <span className="split">
      <span className="sr-only">{text}</span>
      {words.map((word, i) => (
        <Fragment key={`${word}-${i}`}>
          <span className="split-clip" aria-hidden="true">
            <span className={wordClass}>{word}</span>
          </span>
          {i < words.length - 1 ? ' ' : null}
        </Fragment>
      ))}
    </span>
  );
}
