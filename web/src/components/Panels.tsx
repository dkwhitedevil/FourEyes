// The six lower panels: Break-it lab, Evidence, Ready to submit, Preflight,
// Vendor master and Who can do what.

import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useEffect, useState } from 'react';
import { MANUAL_STEPS, POWERS, REFUSALS, autoReadiness, loadTicks, saveTicks } from '../lib/desk';
import type { AppState, Desk } from '../types';
import { Meter } from './fx/Meter';

interface Props {
  app: AppState | null;
  desk: Desk;
  live: boolean;
  busy: boolean;
  onRefusal: (kind: string, txId: string | undefined) => void;
  onCopyEvidence: () => void;
  onCopy: (text: string, what: string) => void;
}

export function Panels({ app, desk, live, busy, onRefusal, onCopyEvidence, onCopy }: Props) {
  return (
    <section className="panels" aria-label="Tests, evidence and checklists">
      <BreakItLab app={app} live={live} busy={busy} onRefusal={onRefusal} />
      <EvidencePanel desk={desk} live={live} onCopyEvidence={onCopyEvidence} />
      <ReadyPanel app={app} desk={desk} />
      <PreflightPanel app={app} />
      <VendorPanel app={app} onCopy={onCopy} />
      <PowersPanel />
    </section>
  );
}

// ------------------------------------------------------------ Break-it lab

function BreakItLab({
  app,
  live,
  busy,
  onRefusal,
}: {
  app: AppState | null;
  live: boolean;
  busy: boolean;
  onRefusal: (kind: string, txId: string | undefined) => void;
}) {
  const pending = app?.chain?.pendingTxIds ?? [];
  const latest = pending[pending.length - 1] ?? '';
  const [ids, setIds] = useState<Record<string, string>>({});

  // Offer the newest pending request number until the person types their own.
  useEffect(() => {
    if (!latest) return;
    setIds((current) => {
      const next = { ...current };
      for (const t of REFUSALS) if (t.needsId && !next[t.kind]) next[t.kind] = latest;
      return next;
    });
  }, [latest]);

  return (
    <div className="panel panel-red">
      <h2>Break-it lab</h2>
      <p className="lede">
        Each button sends a real transaction from an agent key that lacks the permission. A refusal recorded on-chain
        proves the rules live in the account, not in this app.
      </p>
      {REFUSALS.map((t) => (
        <div className="lab-item" key={t.kind}>
          <strong>{t.title}</strong>
          <span>{t.why}</span>
          <div className="linkrow">
            {t.needsId ? (
              <input
                className="input"
                type="text"
                inputMode="numeric"
                placeholder="Request no."
                aria-label={`Request number for: ${t.title}`}
                value={ids[t.kind] ?? ''}
                onChange={(e) => setIds((current) => ({ ...current, [t.kind]: e.target.value }))}
              />
            ) : null}
            <button
              type="button"
              className="btn btn-small btn-red"
              disabled={busy || !live}
              onClick={() => onRefusal(t.kind, t.needsId ? (ids[t.kind] ?? '').trim() : undefined)}
            >
              Send it
            </button>
          </div>
        </div>
      ))}
      {live ? null : <p className="note">Not available in simulation. These tests need a real account.</p>}
    </div>
  );
}

// ------------------------------------------------------------ Evidence

function EvidencePanel({ desk, live, onCopyEvidence }: { desk: Desk; live: boolean; onCopyEvidence: () => void }) {
  const [listRef] = useAutoAnimate<HTMLOListElement>({ duration: 240 });
  const tone = (outcome: string) => (outcome === 'refused' ? 'red' : outcome === 'NOT REFUSED' ? 'yellow' : 'green');

  return (
    <div className="panel">
      <div className="section-head">
        <h2>Evidence</h2>
        <button type="button" className="btn btn-small" onClick={onCopyEvidence} disabled={!desk.evidence.length}>
          Copy as Markdown
        </button>
      </div>
      <p className="lede">Every on-chain link this desk has recorded, newest first.</p>
      <ol className="timeline" ref={listRef}>
        {desk.evidence.length === 0 ? (
          <li className="empty" key="empty">
            {live
              ? 'Nothing recorded yet. Post a request to start.'
              : 'Nothing yet. On-chain links appear here once the app is connected to an account.'}
          </li>
        ) : (
          desk.evidence.map((e) => (
            <li className={e.kind} key={e.id}>
              <div className="when">{e.ts.slice(0, 19).replace('T', ' ')} UTC</div>
              <div>
                {e.label}. <span className={`badge ${tone(e.outcome)}`}>{e.outcome}</span>
                {e.url ? (
                  <>
                    {' '}
                    <a href={e.url} target="_blank" rel="noopener">
                      transaction
                    </a>
                  </>
                ) : null}
              </div>
              {e.kind === 'refusal' && e.detail ? <div className="soft evidence-detail">{e.detail}</div> : null}
            </li>
          ))
        )}
      </ol>
    </div>
  );
}

// ------------------------------------------------------------ Ready to submit?

function ReadyPanel({ app, desk }: { app: AppState | null; desk: Desk }) {
  const [ticks, setTicks] = useState<Record<string, boolean>>(() => loadTicks());
  const auto = autoReadiness(app, desk.results);
  const total = auto.length + MANUAL_STEPS.length;
  const done = auto.filter(([, ok]) => ok).length + MANUAL_STEPS.filter(([key]) => ticks[key]).length;

  function toggle(key: string, value: boolean) {
    const next = { ...ticks, [key]: value };
    setTicks(next);
    saveTicks(next);
  }

  return (
    <div className="panel panel-green">
      <h2>Ready to submit?</h2>
      <p className="lede">The first group fills itself in from what happened on-chain. Tick the rest yourself.</p>
      <Meter percent={(done / total) * 100} label={`${done} of ${total} done`} progress />
      <ul className="checklist">
        <li className="group">Filled in from the chain</li>
        {auto.map(([label, ok]) => (
          <li key={label} className={ok ? 'yes' : 'unknown'}>
            <span className="box" aria-label={ok ? 'done' : 'not yet'}>
              {ok ? '✓' : ''}
            </span>
            <span className="what">{label}</span>
          </li>
        ))}
        <li className="group">Tick these yourself</li>
        {MANUAL_STEPS.map(([key, label]) => (
          <li key={key}>
            <label>
              <input type="checkbox" checked={Boolean(ticks[key])} onChange={(e) => toggle(key, e.target.checked)} />
              <span className="what">{label}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ------------------------------------------------------------ Preflight

function PreflightPanel({ app }: { app: AppState | null }) {
  const items = app?.preflight ?? [];
  return (
    <div className="panel panel-blue">
      <h2>Preflight</h2>
      <p className="lede">Everything that must be true before an on-chain run.</p>
      <ul className="checklist">
        {items.map((item) => {
          const cls = item.ok === true ? 'yes' : item.ok === false ? 'nope' : 'unknown';
          const say = item.ok === true ? 'ready' : item.ok === false ? 'needs fixing' : 'cannot tell yet';
          const mark = item.ok === true ? '✓' : item.ok === false ? '✕' : '?';
          return (
            <li key={item.label} className={cls}>
              <span className="box" aria-label={say}>
                {mark}
              </span>
              <span className="what">{item.label}</span>
              <span className="why">{item.detail}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ------------------------------------------------------------ Vendor master

function VendorPanel({ app, onCopy }: { app: AppState | null; onCopy: (text: string, what: string) => void }) {
  return (
    <div className="panel">
      <h2>Vendor master</h2>
      <p className="lede">The Checker's source of truth. The Maker never reads it.</p>
      <div>
        {(app?.vendors ?? []).map((vendor) => (
          <div className="vendor" key={vendor.id}>
            <div>
              <strong>{vendor.name}</strong>
              <span className="mono">{vendor.address}</span>
            </div>
            <button type="button" className="btn btn-small" onClick={() => onCopy(vendor.address, `${vendor.name} address`)}>
              Copy
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------ Who can do what

function PowersPanel() {
  return (
    <div className="panel panel-yellow">
      <h2>Who can do what</h2>
      <p className="lede">The governed account checks every step against this split.</p>
      <table className="powers">
        <thead>
          <tr>
            <th scope="col">Step</th>
            {['Maker', 'Checker', 'Person', 'Owner'].map((name) => (
              <th scope="col" key={name}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {POWERS.map(([label, ...cells]) => (
            <tr key={label}>
              <td>{label}</td>
              {cells.map((cell, i) => (
                <td key={i} className={cell ? 'y' : 'n'} aria-label={cell ? 'yes' : 'no'}>
                  {cell ? '✓' : '–'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
