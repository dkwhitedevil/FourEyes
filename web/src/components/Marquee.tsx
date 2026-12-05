// The rules of the desk, running across the page. Pure CSS motion, paused on hover
// and switched off for people who ask for reduced motion (see base.css).

import { Fragment } from 'react';

const RULES = [
  'The Maker cannot approve',
  'The Checker cannot request',
  'A person broadcasts',
  'The account enforces all three',
  'No single key moves money',
];

export function Marquee() {
  // Two copies, so the loop has no seam.
  const loop = [...RULES, ...RULES];
  return (
    <div className="marquee" aria-hidden="true">
      <div className="marquee-track">
        {loop.map((rule, i) => (
          <Fragment key={i}>
            <span>{rule}</span>
            <b>●</b>
          </Fragment>
        ))}
      </div>
    </div>
  );
}
