// The board: one row per invoice, four eyes per row.
// Rows glide to their new place when a filter or search changes them (AutoAnimate).
// The filter pill slides between tabs (Motion shared layout, see SlidingTabs).

import { useAutoAnimate } from '@formkit/auto-animate/react';
import type { KeyboardEvent } from 'react';
import { FILTERS, lanes, usd, visibleRows, type FilterId } from '../lib/desk';
import type { DeskRow, Lane } from '../types';
import { Eye } from './fx/Eye';
import { SlidingTabs } from './fx/SlidingTabs';

interface Props {
  rows: DeskRow[];
  live: boolean;
  loaded: boolean;
  filter: FilterId;
  query: string;
  selectedId: number | null;
  onFilter: (id: FilterId) => void;
  onQuery: (text: string) => void;
  onSelect: (id: number) => void;
}

function LaneCell({ cls, name, lane }: { cls: string; name: string; lane: Lane }) {
  return (
    <div className="lane">
      <Eye cls={cls} state={lane.state} />
      <div className="lane-text">
        <span className="lane-name">{name}</span>
        <span className="lane-main">{lane.main}</span>
        {lane.sub ? <span className="lane-sub">{lane.sub}</span> : null}
      </div>
    </div>
  );
}

export function Board({ rows, live, loaded, filter, query, selectedId, onFilter, onQuery, onSelect }: Props) {
  const [listRef] = useAutoAnimate<HTMLDivElement>({ duration: 220, easing: 'ease-out' });
  const shown = visibleRows(rows, filter, query, live);

  const tabs = FILTERS.map((f) => ({
    id: f.id,
    label: f.label,
    count: rows.filter((row) => f.test(row, live)).length,
  }));

  return (
    <section className="board" aria-label="Invoices">
      <div className="board-tools">
        <SlidingTabs name="filter" label="Filter invoices" items={tabs} value={filter} onChange={onFilter} />
        <input
          className="input"
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Search invoice, vendor or wallet"
          aria-label="Search invoices"
        />
      </div>

      <div className="board-head" aria-hidden="true">
        <span>Invoice</span>
        <span className="lane-head c-maker">Maker</span>
        <span className="lane-head c-checker">Checker</span>
        <span className="lane-head c-person">Person</span>
        <span className="lane-head c-account">Account</span>
      </div>

      <div className="rows" id="rows" ref={listRef}>
        {shown.length === 0 ? (
          <div className="empty-board" key="empty">
            {!loaded
              ? 'Loading the invoices.'
              : rows.length
                ? 'No invoice matches this filter. Choose All or clear the search.'
                : 'No invoices yet. Run "npm run seed" in the project folder, then reload.'}
          </div>
        ) : (
          shown.map((row) => {
            const p = row.proposal;
            const l = lanes(row, live);
            const selected = row.invoice.id === selectedId;
            const refused = Boolean(row.verdict) && !row.verdict!.passed;
            const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(row.invoice.id);
              }
            };
            return (
              <div
                key={row.invoice.id}
                className={`row${selected ? ' selected' : ''}${refused ? ' refused' : ''}`}
                role="button"
                tabIndex={0}
                aria-pressed={selected}
                onClick={() => onSelect(row.invoice.id)}
                onKeyDown={onKey}
              >
                <div className="inv">
                  <span className="inv-no">
                    {row.invoice.invoice_no}
                    {row.invoice.origin === 'manual' ? <span className="badge blue">added by you</span> : null}
                  </span>
                  <span className="inv-vendor">{p?.vendor_name ?? 'Unread'}</span>
                  <span className="inv-amount">
                    {p ? usd(p.amount_cents) : `received ${row.invoice.received_at.slice(0, 10)}`}
                  </span>
                </div>
                <LaneCell cls="c-maker" name="Maker" lane={l.maker} />
                <LaneCell cls="c-checker" name="Checker" lane={l.checker} />
                <LaneCell cls="c-person" name="Person" lane={l.person} />
                <LaneCell cls="c-account" name="Account" lane={l.account} />
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
