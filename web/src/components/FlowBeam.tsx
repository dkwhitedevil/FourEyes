// The line that joins the four actors. Each of its three links shows where the
// selected invoice is: waiting (dashed), in motion (dashes travel), done (solid)
// or blocked (red). Hand-written equivalent of the "animated beam" in Magic UI.
// GSAP draws the line once on page load (see App.tsx, class "beam-link").

import type { SegmentState } from '../lib/desk';

const LINKS = ['posts a request', 'signs an approval', 'broadcasts it'];
const DOTS = ['c-maker', 'c-checker', 'c-person', 'c-account'];

export function FlowBeam({ states }: { states: SegmentState[] }) {
  return (
    <div className="beam" role="img" aria-label={describe(states)}>
      {DOTS.map((cls, i) => (
        <div className="beam-part" key={cls}>
          <span className={`beam-dot ${cls}`} />
          {i < LINKS.length ? (
            <span className={`beam-link ${states[i] ?? 'idle'}`}>
              <svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
                <line x1="0" y1="4" x2="100" y2="4" vectorEffect="non-scaling-stroke" />
              </svg>
              <span className="beam-label">{LINKS[i]}</span>
            </span>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function describe(states: SegmentState[]): string {
  const words: Record<SegmentState, string> = {
    idle: 'not started',
    live: 'in progress',
    done: 'done',
    blocked: 'stopped',
  };
  return `Maker to Checker: ${words[states[0] ?? 'idle']}. Checker to person: ${words[states[1] ?? 'idle']}. Person to account: ${words[states[2] ?? 'idle']}.`;
}
