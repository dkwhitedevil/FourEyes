// The selected invoice: progress line, the next step to take, the Checker's
// checks, what the Maker read, and the raw invoice text.
// Motion handles the stamp, the tab change and the list of checks.
// Lottie plays once in the header when the payment has settled.

import { AnimatePresence, motion } from 'motion/react';
import { forwardRef, useRef, type ReactNode } from 'react';
import { eth, fileState, stampFor, stepsFor, usd } from '../lib/desk';
import type { AppState, DeskRow, DetailTab, Verdict } from '../types';
import { SlidingTabs } from './fx/SlidingTabs';
import { SettledLottie } from './SettledLottie';

interface Props {
  row: DeskRow | null;
  app: AppState | null;
  live: boolean;
  busy: boolean;
  error: string | null;
  tab: DetailTab;
  onTab: (tab: DetailTab) => void;
  onAct: (id: number, path: string, body?: unknown) => void;
}

const MARKS = { pass: '✓', fail: '✕', skip: '–' } as const;

export const Detail = forwardRef<HTMLElement, Props>(function Detail(
  { row, app, live, busy, error, tab, onTab, onAct },
  ref,
) {
  if (!row) {
    return (
      <aside className="detail" aria-label="Selected invoice" tabIndex={-1} ref={ref}>
        <div className="detail-body">
          <p className="soft">Select an invoice to see what each actor did with it.</p>
        </div>
      </aside>
    );
  }

  const v = row.verdict;
  const p = row.proposal;
  const stamp = stampFor(row);
  const settled = p?.chain_status === 'COMPLETED';
  const passedCount = v ? v.checks.filter((c) => c.status === 'pass').length : 0;

  const tabs: Array<{ id: DetailTab; label: string }> = [
    { id: 'next', label: 'Next step' },
    { id: 'checks', label: v ? `Checks ${passedCount}/${v.checks.length}` : 'Checks' },
    { id: 'read', label: 'What the Maker read' },
    { id: 'invoice', label: 'Invoice' },
  ];

  let body: ReactNode;
  if (tab === 'checks') body = <ChecksView verdict={v} />;
  else if (tab === 'read') body = <ReadView row={row} />;
  else if (tab === 'invoice') body = <pre className="invoice-text">{row.invoice.raw_text}</pre>;
  else body = <NextStep row={row} app={app} live={live} busy={busy} onAct={onAct} />;

  return (
    <aside className="detail" aria-label="Selected invoice" tabIndex={-1} ref={ref}>
      <div className={`detail-head ${stamp.tone}`}>
        <div className="detail-title">
          <h2>{row.invoice.invoice_no}</h2>
          <span className="detail-marks">
            {settled ? <SettledLottie key={`lottie-${row.invoice.id}`} /> : null}
            <AnimatePresence mode="wait" initial={false}>
              {stamp.text ? (
                <motion.span
                  key={`${row.invoice.id}-${stamp.text}`}
                  className="stamp stamp-m"
                  initial={{ opacity: 0, scale: 1.9, rotate: -14 }}
                  animate={{ opacity: 1, scale: 1, rotate: -4 }}
                  exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.08 } }}
                  transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                >
                  {stamp.text}
                </motion.span>
              ) : null}
            </AnimatePresence>
          </span>
        </div>
        <p>
          {p?.vendor_name ?? 'Unread'}
          {p ? `, ${usd(p.amount_cents)}` : ''}
        </p>
        {v && !v.passed && v.headline ? <p>{v.headline}</p> : null}
      </div>

      <div className="detail-body">
        <ol className="stepper" aria-label="Progress">
          {stepsFor(row).map((step) => (
            <li key={step.label} className={step.state}>
              {step.label}
            </li>
          ))}
        </ol>

        <SlidingTabs name="detail" label="Invoice details" items={tabs} value={tab} onChange={onTab} />

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${row.invoice.id}-${tab}`}
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
          >
            {body}
          </motion.div>
        </AnimatePresence>

        {busy ? <p className="working">Working…</p> : null}
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </aside>
  );
});

// ------------------------------------------------------------ tab: checks

function ChecksView({ verdict }: { verdict: Verdict | null }) {
  if (!verdict) return <p className="soft">Not checked yet. Run the Checker from the Next step tab.</p>;
  return (
    <>
      <motion.ul
        className="checks"
        initial="hidden"
        animate="shown"
        variants={{ hidden: {}, shown: { transition: { staggerChildren: 0.045 } } }}
      >
        {verdict.checks.map((check) => (
          <motion.li
            key={check.id}
            className={check.status}
            variants={{ hidden: { opacity: 0, y: 8 }, shown: { opacity: 1, y: 0 } }}
          >
            <span className="mark" aria-label={check.status}>
              {MARKS[check.status] ?? '–'}
            </span>
            <span className="what">{check.label}</span>
            <span className="why">{check.detail}</span>
          </motion.li>
        ))}
      </motion.ul>
      {verdict.source !== 'chain' ? (
        <p className="note">Checked against the proposal only. No on-chain request was compared.</p>
      ) : null}
    </>
  );
}

// ------------------------------------------------------------ tab: what the Maker read

function ReadView({ row }: { row: DeskRow }) {
  const p = row.proposal;
  if (!p) return <p className="soft">Not read yet. Run the Maker from the Next step tab.</p>;
  return (
    <>
      <dl className="kv">
        <dt>Vendor</dt>
        <dd>{p.vendor_name ?? 'not found'}</dd>
        <dt>Invoice</dt>
        <dd>{p.invoice_no ?? 'not found'}</dd>
        <dt>Order</dt>
        <dd>{p.po_no ?? 'not found'}</dd>
        <dt>Amount</dt>
        <dd>
          {usd(p.amount_cents)}, paid as {eth(p.amount_wei)} of test ETH
        </dd>
        <dt>Pay to</dt>
        <dd className="mono">{p.payee ?? 'not found'}</dd>
        <dt>Read by</dt>
        <dd>{p.extracted_by === 'model' ? 'language model' : 'text parser'}</dd>
        {row.links.request ? (
          <>
            <dt>Request</dt>
            <dd>
              <a href={row.links.request} target="_blank" rel="noopener">
                no. {p.chain_tx_id} on the explorer
              </a>
            </dd>
          </>
        ) : null}
        {row.links.settle ? (
          <>
            <dt>Outcome</dt>
            <dd>
              <a href={row.links.settle} target="_blank" rel="noopener">
                transaction on the explorer
              </a>
            </dd>
          </>
        ) : null}
      </dl>
      {p.note ? <p className="note">{p.note}</p> : null}
    </>
  );
}

// ------------------------------------------------------------ tab: next step

interface BtnProps {
  id: number;
  busy: boolean;
  onAct: (id: number, path: string, body?: unknown) => void;
  label: string;
  path: string;
  cls?: string;
}

function Btn({ id, busy, onAct, label, path, cls = '' }: BtnProps) {
  return (
    <button type="button" className={`btn ${cls}`} disabled={busy} onClick={() => onAct(id, path)}>
      {label}
    </button>
  );
}

interface NextProps {
  row: DeskRow;
  app: AppState | null;
  live: boolean;
  busy: boolean;
  onAct: (id: number, path: string, body?: unknown) => void;
}

function NextStep({ row, app, live, busy, onAct }: NextProps) {
  const id = row.invoice.id;
  const p = row.proposal;
  const v = row.verdict;
  const linkInput = useRef<HTMLInputElement>(null);

  const common = { id, busy, onAct };

  const platformLink = (cls: string) =>
    app?.platformUrl ? (
      <a className={`btn ${cls}`} href={app.platformUrl} target="_blank" rel="noopener">
        Open the Platform
      </a>
    ) : null;

  if (!p) {
    return (
      <div className="next">
        <p>The Maker has not read this invoice yet.</p>
        <div className="actions">
          <Btn {...common} label="Read invoice" path="propose" cls="btn-yellow" />
        </div>
      </div>
    );
  }

  const st = p.chain_status;
  let main: ReactNode;

  if (st === 'COMPLETED') {
    main = <p>Settled. The payment left the account after the Maker, the Checker and you each did your part.</p>;
  } else if (st === 'CANCELLED') {
    main = <p>Cancelled on-chain. No money moved.</p>;
  } else if (!v) {
    if (live && !p.chain_tx_id) {
      main = (
        <>
          <p>
            The Maker can post this as a payment request. Posting moves no money: the request waits for the Checker
            and for you.
          </p>
          <div className="actions">
            <Btn {...common} label="Post request on-chain" path="post" cls="btn-yellow" />
            <Btn {...common} label="Check without posting" path="verify" cls="btn-pink" />
          </div>
        </>
      );
    } else {
      main = (
        <>
          <p>
            {p.chain_tx_id
              ? `Request ${p.chain_tx_id} is on-chain. The Checker now compares it with the records.`
              : 'Ready for the Checker.'}
          </p>
          <div className="actions">
            <Btn {...common} label={p.chain_tx_id ? 'Check against the chain' : 'Check'} path="verify" cls="btn-pink" />
          </div>
        </>
      );
    }
  } else if (!v.passed) {
    if (p.chain_tx_id && st === 'PENDING') {
      main = (
        <>
          <p>
            The Checker refused, so nothing will be signed. Request {p.chain_tx_id} is still holding on-chain. Cancel
            it:
          </p>
          <ol>
            <li>Open the account in the Bloxchain Platform with the Owner or Checker wallet.</li>
            <li>Go to Approvals, open request {p.chain_tx_id}, choose Cancel.</li>
            <li>Paste the transaction link below.</li>
          </ol>
          <div className="actions">
            {platformLink('btn-blue')}
            <Btn {...common} label="Check again" path="verify" />
          </div>
        </>
      );
    } else {
      main = (
        <>
          <p>Refused. Nothing was posted, so there is nothing to cancel.</p>
          <div className="actions">
            <Btn {...common} label="Check again" path="verify" />
          </div>
        </>
      );
    }
  } else if (!live) {
    main = (
      <>
        <p>Passed. In simulation nothing is posted. Fill in .env to settle this on-chain.</p>
        <div className="actions">
          <Btn {...common} label="Check again" path="verify" />
        </div>
      </>
    );
  } else if (!p.chain_tx_id) {
    main = (
      <>
        <p>Passed on paper. Post the request so the Checker can verify what is actually on-chain.</p>
        <div className="actions">
          <Btn {...common} label="Post request on-chain" path="post" cls="btn-yellow" />
        </div>
      </>
    );
  } else if (v.source !== 'chain') {
    main = (
      <>
        <p>The request is on-chain but has not been compared with it yet.</p>
        <div className="actions">
          <Btn {...common} label="Check against the chain" path="verify" cls="btn-pink" />
        </div>
      </>
    );
  } else {
    const f = fileState(v);
    if (!f || !f.valid) {
      main = (
        <>
          <p>
            {f
              ? 'The signed file has expired. Sign a fresh one.'
              : 'Every check passed. The Checker can sign an approval with its own key.'}
          </p>
          <div className="actions">
            <Btn {...common} label="Sign approval file" path="sign" cls="btn-pink" />
          </div>
        </>
      );
    } else {
      main = (
        <>
          <p>The approval is signed and valid for {f.minutes} more minutes. Now it is your turn:</p>
          <ol>
            <li>Download the file.</li>
            <li>In the Bloxchain Platform open Approvals, then Import signed file.</li>
            <li>Read the decoded preview: action, payee, amount, signer.</li>
            <li>Choose Add to Approved, then Execute with the Broadcaster wallet.</li>
            <li>Paste the transaction link below.</li>
          </ol>
          <div className="actions">
            <a className="btn btn-blue" href={`/api/invoices/${id}/file`} download>
              Download signed file
            </a>
            {platformLink('')}
          </div>
          <p className="note">
            Treat the file like a signed cheque. Anyone who holds it and may submit can execute it until it expires.
          </p>
        </>
      );
    }
  }

  return (
    <div className="next">
      {main}
      {p.chain_tx_id ? (
        <div className="linkrow">
          <input
            ref={linkInput}
            key={`${id}-${p.settle_tx_hash ?? ''}`}
            className="input"
            type="text"
            placeholder="Transaction hash or explorer link"
            aria-label="Transaction hash or explorer link"
            defaultValue={p.settle_tx_hash ?? ''}
          />
          <button
            type="button"
            className="btn btn-small"
            disabled={busy}
            onClick={() => onAct(id, 'settle-link', { hash: linkInput.current?.value ?? '' })}
          >
            Save link
          </button>
          <button type="button" className="btn btn-small" disabled={busy} onClick={() => onAct(id, 'refresh')}>
            Refresh status
          </button>
        </div>
      ) : (
        <div className="actions actions-below">
          <button type="button" className="btn btn-small btn-quiet" disabled={busy} onClick={() => onAct(id, 'propose')}>
            Read invoice again
          </button>
        </div>
      )}
    </div>
  );
}
