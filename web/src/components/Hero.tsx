// The opening band. On the left, what this desk is. On the right, the four eyes
// of the invoice you have selected, large: each opens, crosses out or blinks as
// that actor signs off, refuses or waits. The pupils follow the pointer.

import { lanes, segments, usd } from '../lib/desk';
import type { DeskRow } from '../types';
import { BigEye } from './fx/Eye';
import { ScrambleText } from './fx/ScrambleText';
import { SplitText } from './fx/SplitText';
import { FlowBeam } from './FlowBeam';
import { RiveSlot } from './RiveSlot';

interface Props {
  row: DeskRow | null;
  live: boolean;
  busy: boolean;
  runLabel: string;
  onRunAll: () => void;
  onAdd: () => void;
}

const EMPTY_LANES = {
  maker: { state: 'shut' as const, main: 'Not read', sub: '' },
  checker: { state: 'shut' as const, main: 'Not checked', sub: '' },
  person: { state: 'shut' as const, main: 'Nothing to do', sub: '' },
  account: { state: 'shut' as const, main: 'No request', sub: '' },
};

export function Hero({ row, live, busy, runLabel, onRunAll, onAdd }: Props) {
  const l = row ? lanes(row, live) : EMPTY_LANES;
  const p = row?.proposal;

  return (
    <section className="hero" aria-label="What this desk does">
      <div className="hero-copy">
        <h2 className="hero-title">
          <SplitText text="No single key moves money." />
        </h2>
        <p className="hero-lede">
          A Maker agent proposes each payment. A Checker agent with a different key verifies it against the books. A
          person broadcasts it. The governed account refuses every other order of events.
        </p>
        <div className="hero-actions">
          <button type="button" className="btn btn-yellow btn-big" disabled={busy} onClick={onRunAll}>
            {runLabel}
          </button>
          <button type="button" className="btn btn-big" disabled={busy} onClick={onAdd}>
            Add an invoice
          </button>
        </div>
        <RiveSlot />
      </div>

      <div className="hero-stage">
        <p className="hero-stage-head">
          {row ? (
            <>
              <span className="hero-stage-no">
                <ScrambleText text={row.invoice.invoice_no} />
              </span>
              <span className="hero-stage-meta">
                {p?.vendor_name ?? 'Unread'}
                {p ? `, ${usd(p.amount_cents)}` : ''}
              </span>
            </>
          ) : (
            <span className="hero-stage-meta">Select an invoice to watch its four eyes.</span>
          )}
        </p>
        <div className="bigeyes">
          <BigEye cls="c-maker" state={l.maker.state} name="Maker" caption={l.maker.main} />
          <BigEye cls="c-checker" state={l.checker.state} name="Checker" caption={l.checker.main} />
          <BigEye cls="c-person" state={l.person.state} name="Person" caption={l.person.main} />
          <BigEye cls="c-account" state={l.account.state} name="Account" caption={l.account.main} />
        </div>
        <FlowBeam states={segments(l)} />
      </div>
    </section>
  );
}
