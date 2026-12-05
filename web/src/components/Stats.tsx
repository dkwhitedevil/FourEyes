// The score. Numbers roll to their new value while both agents work through the invoices.

import type { Results } from '../types';
import { Meter } from './fx/Meter';
import { NumberTicker } from './fx/NumberTicker';

function Tile({ label, value, tone = '' }: { label: string; value: number; tone?: string }) {
  return (
    <dl className={`stat ${tone}`}>
      <dt>{label}</dt>
      <dd>
        <NumberTicker value={value} />
      </dd>
    </dl>
  );
}

export function Stats({ results, onCopy }: { results: Results | null; onCopy: () => void }) {
  const r = results;
  const caught = r && r.badProposedByMaker ? Math.round((r.badRefused / r.badProposedByMaker) * 100) : 0;

  return (
    <section className="stats-wrap" aria-label="Results so far">
      <div className="section-head">
        <h2>The score</h2>
        <button type="button" className="btn btn-small" onClick={onCopy} disabled={!r}>
          Copy results as Markdown
        </button>
      </div>

      {r ? (
        <div className="stats">
          <Tile label="Invoices received" value={r.invoices + r.manualInvoices} />
          <Tile label="Proposed by the Maker" value={r.proposedByMaker} />
          <Tile label="Passed by the Checker" value={r.passedByChecker} tone={r.passedByChecker ? 'good' : ''} />
          <Tile label="Refused by the Checker" value={r.refusedByChecker} tone={r.refusedByChecker ? 'hot' : ''} />
          <dl className="stat wide">
            <dt>Bad invoices caught</dt>
            <dd>
              <NumberTicker value={r.badRefused} /> of <NumberTicker value={r.badProposedByMaker} />
            </dd>
            <dd className="stat-extra">
              <Meter percent={caught} label={r.checked ? `${caught}% of the bad ones stopped` : 'not run yet'} />
            </dd>
          </dl>
          <Tile label="Settled on-chain" value={r.settledOnChain} />
          <Tile label="Refused by the account" value={r.refusedByChain} tone={r.refusedByChain ? 'hot' : ''} />
        </div>
      ) : (
        <p className="soft">Waiting for the desk.</p>
      )}
    </section>
  );
}
