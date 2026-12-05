// Four Eyes desk, React edition.
//
// Which engine does what on this page:
//   GSAP + ScrollTrigger   the one page-load sequence, and the panels rising as you reach them
//   Motion                 pupils that follow the pointer, tilting cards, rolling numbers,
//                          the sliding tab pill, the stamp, tab changes, the dialog and toasts
//   AutoAnimate            board rows and evidence lines gliding to their new place
//   Lottie                 the four dots that land when a payment settles
//   Rive                   optional: appears only if you add web/public/animations/four-eyes.riv
//
// All data comes from the local API in src/server.ts. Nothing here holds a key.

import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { Actors } from './components/Actors';
import { AddInvoiceDialog } from './components/AddInvoiceDialog';
import { Alerts } from './components/Alerts';
import { Board } from './components/Board';
import { Detail } from './components/Detail';
import { Hero } from './components/Hero';
import { Marquee } from './components/Marquee';
import { Panels } from './components/Panels';
import { Stats } from './components/Stats';
import { Toasts } from './components/Toasts';
import { TopBar } from './components/TopBar';
import { evidenceMarkdown, resultsMarkdown, type FilterId } from './lib/desk';
import type { AppState, Desk, DeskRow, DetailTab, RefusalResult, ToastItem } from './types';

gsap.registerPlugin(useGSAP, ScrollTrigger);

const EMPTY_DESK: Desk = { rows: [], results: null, evidence: [] };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

export default function App() {
  const [app, setApp] = useState<AppState | null>(null);
  const [desk, setDesk] = useState<Desk>(EMPTY_DESK);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [busy, setBusyState] = useState(false);
  const [progress, setProgress] = useState<{ at: number; total: number } | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>('next');
  const [filter, setFilter] = useState<FilterId>('all');
  const [query, setQuery] = useState('');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [, setTick] = useState(0);

  const root = useRef<HTMLDivElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const busyRef = useRef(false);
  const deskRef = useRef(desk);
  deskRef.current = desk;
  const toastId = useRef(0);

  const live = app?.mode === 'onchain';
  const selectedRow = desk.rows.find((row) => row.invoice.id === selectedId) ?? null;

  function setBusy(value: boolean) {
    busyRef.current = value;
    setBusyState(value);
  }

  // ------------------------------------------------------------ toasts and clipboard

  function dismissToast(id: number) {
    setToasts((items) => items.filter((item) => item.id !== id));
  }

  function toast(message: string, bad = false) {
    const id = ++toastId.current;
    setToasts((items) => [...items.slice(-3), { id, message, bad }]);
    window.setTimeout(() => dismissToast(id), bad ? 10000 : 4000);
  }

  async function copyText(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    toast(`${what} copied.`);
  }

  // ------------------------------------------------------------ loading

  async function refreshDesk(): Promise<Desk> {
    const next = await api.get<Desk>('/api/desk');
    setDesk(next);
    setSelectedId((current) => (current === null && next.rows.length ? next.rows[0].invoice.id : current));
    return next;
  }

  async function refreshState(): Promise<void> {
    setApp(await api.get<AppState>('/api/state'));
  }

  async function refreshAll(): Promise<void> {
    await Promise.all([refreshState(), refreshDesk()]);
    setLoaded(true);
    setLoadError(null);
  }

  useEffect(() => {
    refreshAll().catch((err) => {
      setLoaded(true);
      setLoadError(messageOf(err));
    });
    // Keep the "minutes left" on signed files honest without a reload.
    const timer = window.setInterval(() => {
      if (!busyRef.current && deskRef.current.rows.some((row) => row.verdict?.signed_file)) setTick((n) => n + 1);
    }, 30000);
    return () => window.clearInterval(timer);
    // Runs once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ------------------------------------------------------------ the page-load sequence (GSAP)

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const done = { clearProps: 'all' };
        gsap
          .timeline({ defaults: { ease: 'power3.out' } })
          .from('.split-word', { yPercent: 118, duration: 0.7, stagger: 0.07, ...done })
          .from('.hero-lede', { opacity: 0, y: 14, duration: 0.45, ...done }, '-=0.35')
          .from('.hero-actions .btn', { opacity: 0, y: 14, duration: 0.35, stagger: 0.07, ...done }, '-=0.25')
          .from('.hero-stage', { opacity: 0, x: 44, rotate: 2, duration: 0.6, ...done }, 0.15)
          .from('.bigeye', { scale: 0, duration: 0.5, stagger: 0.08, ease: 'back.out(2)', ...done }, 0.45)
          .from('.beam-link svg', { scaleX: 0, transformOrigin: 'left center', duration: 0.4, stagger: 0.1, ...done }, 0.9)
          .from('.actor-slot', { opacity: 0, y: 36, rotate: -2, duration: 0.55, stagger: 0.09, ease: 'back.out(1.4)', ...done }, 0.7);

        // The lower panels rise as each one scrolls into view, once.
        ScrollTrigger.batch('.panel', {
          start: 'top 94%',
          once: true,
          onEnter: (panels) => gsap.from(panels, { opacity: 0, y: 30, duration: 0.5, stagger: 0.08, ease: 'power2.out', ...done }),
        });
      });
    },
    { scope: root },
  );

  // The page grows when the invoices arrive, so scroll positions must be measured again.
  useEffect(() => {
    ScrollTrigger.refresh();
  }, [loaded, desk.rows.length]);

  // ------------------------------------------------------------ actions

  function select(id: number) {
    setSelectedId(id);
    setDetailError(null);
    setDetailTab('next');
    if (window.matchMedia('(max-width: 1220px)').matches) {
      window.setTimeout(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
    }
  }

  /** One step on one invoice: propose, post, verify, sign, refresh or settle-link. */
  async function act(id: number, path: string, body?: unknown) {
    if (busyRef.current) return;
    setBusy(true);
    setDetailError(null);
    try {
      const updated = await api.post<DeskRow>(`/api/invoices/${id}/${path}`, body);
      await refreshDesk();
      if (path === 'verify' && updated.verdict && !updated.verdict.passed) {
        setDetailTab((tab) => (tab === 'next' ? 'checks' : tab));
      }
      // Steps that touch the chain change balances and pending requests.
      if (live && ['post', 'refresh', 'settle-link'].includes(path)) {
        refreshState().catch(() => {
          /* the desk itself is already up to date */
        });
      }
    } catch (err) {
      setDetailError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  /** Both agents, one invoice after another, so every eye can be watched as it opens. */
  async function runAll() {
    if (busyRef.current) return;
    setBusy(true);
    setFilter('all');
    setQuery('');
    try {
      const todo = [...deskRef.current.rows];
      let latest = deskRef.current;
      for (const [index, row] of todo.entries()) {
        const id = row.invoice.id;
        setProgress({ at: index + 1, total: todo.length });
        if (!row.proposal) await api.post(`/api/invoices/${id}/propose`);
        await api.post(`/api/invoices/${id}/verify`);
        setSelectedId(id);
        latest = await refreshDesk();
        await sleep(140);
      }
      const r = latest.results;
      if (r) {
        toast(
          `Done. The Checker refused ${r.refusedByChecker} of ${r.proposedByMaker} proposals and caught ${r.badRefused} of ${r.badProposedByMaker} bad ones.`,
        );
      }
    } catch (err) {
      toast(messageOf(err), true);
    } finally {
      setProgress(null);
      setBusy(false);
    }
  }

  async function reset() {
    if (busyRef.current) return;
    try {
      await api.post('/api/reset');
      toast('Decisions cleared.');
    } catch (err) {
      toast(messageOf(err), true);
    }
    await refreshAll().catch((err) => toast(messageOf(err), true));
  }

  async function refreshChain() {
    if (busyRef.current) return;
    setBusy(true);
    try {
      const r = await api.post<{ checked: number; changed: number; errors: string[] }>('/api/refresh-all');
      toast(
        r.errors.length
          ? `Checked ${r.checked}. Could not read: ${r.errors.join('; ')}`
          : `Checked ${r.checked} request${r.checked === 1 ? '' : 's'}; ${r.changed} changed.`,
        r.errors.length > 0,
      );
    } catch (err) {
      toast(messageOf(err), true);
    } finally {
      setBusy(false);
      await refreshAll().catch((err) => toast(messageOf(err), true));
    }
  }

  /** Adds a pasted invoice and sends it through both agents straight away. */
  async function addInvoice(text: string) {
    // A failure here is shown inside the dialog, which stays open.
    const row = await api.post<DeskRow>('/api/invoices', { text });
    const id = row.invoice.id;
    setDialogOpen(false);
    try {
      await api.post(`/api/invoices/${id}/propose`);
      await api.post(`/api/invoices/${id}/verify`);
      setFilter('all');
      setQuery('');
      setSelectedId(id);
      setDetailError(null);
      setDetailTab('checks');
      const next = await refreshDesk();
      const added = next.rows.find((r) => r.invoice.id === id);
      const passed = Boolean(added?.verdict?.passed);
      toast(
        passed
          ? 'Added. The Checker passed it.'
          : `Added. The Checker refused it: ${added?.verdict?.headline ?? 'see the checks'}.`,
        !passed,
      );
      window.setTimeout(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 0);
    } catch (err) {
      toast(messageOf(err), true);
      await refreshDesk().catch(() => undefined);
    }
  }

  /** Sends a transaction the account is expected to refuse. */
  async function runRefusal(kind: string, txId: string | undefined) {
    if (busyRef.current) return;
    setBusy(true);
    try {
      const r = await api.post<RefusalResult>(`/api/refusal-tests/${kind}`, { txId });
      toast(
        r.refused
          ? `Refused by the account. ${r.hash ? 'The link is under Evidence.' : r.detail}`
          : `Not refused: ${r.detail}`,
        !r.refused,
      );
    } catch (err) {
      toast(messageOf(err), true);
    } finally {
      setBusy(false);
      await refreshAll().catch((err) => toast(messageOf(err), true));
    }
  }

  const runLabel = progress ? `Working on ${progress.at} of ${progress.total}` : 'Run both agents on every invoice';

  return (
    <div className="page" ref={root}>
      <a className="skip" href="#rows">
        Skip to the invoices
      </a>

      <TopBar app={app} busy={busy} onRefreshChain={refreshChain} onReset={reset} />
      <Marquee />
      <Alerts app={app} loadError={loadError} />

      <Hero
        row={selectedRow}
        live={live}
        busy={busy || !loaded}
        runLabel={runLabel}
        onRunAll={runAll}
        onAdd={() => setDialogOpen(true)}
      />

      <Actors app={app} />

      <Stats results={desk.results} onCopy={() => copyText(resultsMarkdown(desk.results), 'Results table')} />

      <main className="work">
        <Board
          rows={desk.rows}
          live={live}
          loaded={loaded}
          filter={filter}
          query={query}
          selectedId={selectedId}
          onFilter={setFilter}
          onQuery={setQuery}
          onSelect={select}
        />
        <Detail
          ref={detailRef}
          row={selectedRow}
          app={app}
          live={live}
          busy={busy}
          error={detailError}
          tab={detailTab}
          onTab={setDetailTab}
          onAct={act}
        />
      </main>

      <Panels
        app={app}
        desk={desk}
        live={live}
        busy={busy}
        onRefusal={runRefusal}
        onCopyEvidence={() => copyText(evidenceMarkdown(desk), 'Evidence table')}
        onCopy={copyText}
      />

      <AddInvoiceDialog
        open={dialogOpen}
        vendors={app?.vendors ?? []}
        onClose={() => setDialogOpen(false)}
        onSubmit={addInvoice}
      />

      <Toasts items={toasts} onDismiss={dismissToast} />
    </div>
  );
}
