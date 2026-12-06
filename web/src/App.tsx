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
import Setup from './components/Setup';
import './styles/setup.css';

gsap.registerPlugin(useGSAP, ScrollTrigger);

const EMPTY_DESK: Desk = { rows: [], results: null, evidence: [] };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

type WorkspaceView = 'landing' | 'dashboard' | 'treasury' | 'vendors' | 'invoices' | 'agents' | 'approvals' | 'transactions' | 'security' | 'audit';
const WORKSPACE_VIEWS: Array<{ id: WorkspaceView; label: string }> = [
  { id: 'landing', label: 'Landing' }, { id: 'dashboard', label: 'Overview' }, { id: 'treasury', label: 'Treasury' },
  { id: 'vendors', label: 'Vendors' }, { id: 'invoices', label: 'Invoices' }, { id: 'agents', label: 'Agent Desk' },
  { id: 'approvals', label: 'Approvals' }, { id: 'transactions', label: 'Transactions' },
  { id: 'security', label: 'Security' }, { id: 'audit', label: 'Audit History' },
];
function parseView(hash: string): WorkspaceView {
  const value = hash.replace(/^#\/|^#/,'').replace(/^\//,'').split('/')[0];
  return WORKSPACE_VIEWS.some((item) => item.id === value) ? value as WorkspaceView : 'landing';
}
interface DashboardSummary {
  metrics: { totalInvoices: number; pendingApprovals: number; approvedInvoices: number; successfulPayments: number; rejectedInvoices: number; blockedRequests: number; blockedRequestedCents: number; treasuryBalanceWei: string | null };
  agents: { maker: { available: boolean; proposals: number; lastActivity: string | null }; checker: { available: boolean; verified: number; rejected: number; lastActivity: string | null }; broadcaster: { available: boolean; pending: number; successful: number; failed: number } };
  recent: Array<{ id: number; invoiceId: number; state: string; actor: string | null; detail: string | null; txHash: string | null; createdAt: string }>;
}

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
  const [view, setView] = useState<WorkspaceView>(() => parseView(window.location.hash));
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [audit, setAudit] = useState<Array<{ id: number; invoiceId: number; state: string; actor: string | null; detail: string | null; txHash: string | null; createdAt: string }>>([]);
  const [uploadBusy, setUploadBusy] = useState(false);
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
    try {
      const next = await api.get<Desk>('/api/desk');
      setDesk(next);
      setSelectedId((current) => (current === null && next.rows.length ? next.rows[0].invoice.id : current));
      return next;
    } catch {
      setDesk(EMPTY_DESK);
      return EMPTY_DESK;
    }
  }

  async function refreshState(): Promise<void> {
    try {
      setApp(await api.get<AppState>('/api/state'));
    } catch {
      setApp({
        mode: 'simulation', extractor: 'text parser', modelConfigured: false,
        account: null, accountUrl: null, platformUrl: null,
        makerAddress: null, checkerAddress: null, weiPerUsd: '100000000000',
        vendors: [], chain: null, chainError: null,
        preflight: [{ label: 'Hosted public preview', ok: true, detail: 'The interface is available. Use the local server for private-agent and wallet operations.' }],
      });
    }
  }

  async function refreshDashboard(): Promise<void> {
    try { setDashboard(await api.get<DashboardSummary>('/api/dashboard')); } catch { setDashboard(null); }
  }
  async function refreshAudit(): Promise<void> {
    try { setAudit((await api.get<{ audit: typeof audit }>('/api/payment-audit')).audit); } catch { setAudit([]); }
  }

  async function refreshAll(): Promise<void> {
    await Promise.all([refreshState(), refreshDesk(), refreshDashboard(), refreshAudit()]);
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

  // ------------------------------------------------------------ route synchronization and helpers

  useEffect(() => {
    const sync = () => setView(parseView(window.location.hash));
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  function navigate(next: WorkspaceView) {
    setView(next);
    if (window.location.hash !== `#/${next}`) window.location.hash = `/${next}`;
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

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

  async function uploadPdfs(files: FileList | null, batch: boolean) {
    if (!files?.length || uploadBusy) return;
    setUploadBusy(true);
    try {
      const form = new FormData();
      if (batch) Array.from(files).forEach((file) => form.append('invoices', file));
      else form.append('invoice', files[0]);
      const res = await fetch(batch ? '/api/invoices/pdf-batch' : '/api/invoices/pdf', { method: 'POST', body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error ?? 'PDF upload failed');
      await refreshAll();
      toast(batch ? `Batch processed ${(data as { rows?: unknown[] }).rows?.length ?? files.length} invoices.` : 'PDF uploaded and extracted.');
      navigate(batch ? 'agents' : 'agents');
    } catch (err) {
      toast(messageOf(err), true);
    } finally {
      setUploadBusy(false);
    }
  }

  async function registerVendor(form: FormData) {
    if (busyRef.current) return;
    setBusy(true);
    try {
      await api.post('/api/vendors', {
        name: form.get('name'), address: form.get('address'), vendorId: form.get('vendorId') || undefined,
        paymentLimitWei: form.get('paymentLimitWei') || undefined,
      });
      await refreshState();
      toast('Trusted vendor registered.');
    } catch (err) {
      toast(messageOf(err), true);
    } finally {
      setBusy(false);
    }
  }

  const runLabel = progress ? `Working on ${progress.at} of ${progress.total}` : 'Run both agents on every invoice';

  return (
    <div className="page" ref={root}>
      <TopBar app={app} busy={busy} onRefreshChain={refreshChain} onReset={reset} />
      <WorkspaceNav view={view} onNavigate={navigate} />
      <Marquee />
      <Alerts app={app} loadError={loadError} />

      <section className="workspace-view" hidden={view !== 'landing'}>
        <Hero row={selectedRow} live={live} busy={busy || !loaded} runLabel="Launch Four Eyes" onRunAll={() => navigate('dashboard')} onAdd={() => navigate('treasury')} />
        <Actors app={app} />
      </section>

      <section className="workspace-view" hidden={view !== 'dashboard'}>
        <header className="workspace-heading"><div><p className="workspace-eyebrow">FINANCIAL OPERATIONS</p><h2>Overview Dashboard</h2><p>Connected treasury activity, agent decisions and financial controls.</p></div></header>
        {dashboard ? <div className="stats-wrap"><div className="stats">
          <dl className="stat"><dt>Treasury balance</dt><dd>{dashboard.metrics.treasuryBalanceWei ?? 'Unavailable'}</dd></dl>
          <dl className="stat"><dt>Total invoices</dt><dd>{dashboard.metrics.totalInvoices}</dd></dl>
          <dl className="stat good"><dt>Approved</dt><dd>{dashboard.metrics.approvedInvoices}</dd></dl>
          <dl className="stat hot"><dt>Blocked</dt><dd>{dashboard.metrics.blockedRequests}</dd></dl>
          <dl className="stat"><dt>Pending approvals</dt><dd>{dashboard.metrics.pendingApprovals}</dd></dl>
          <dl className="stat good"><dt>Successful payments</dt><dd>{dashboard.metrics.successfulPayments}</dd></dl>
          <dl className="stat hot"><dt>Prevented value</dt><dd>{(dashboard.metrics.blockedRequestedCents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })}</dd></dl>
        </div></div> : null}
        <div className="panels">
          <div className="panel panel-yellow"><h2>Maker Agent</h2><p className="lede">{dashboard?.agents.maker.available ? 'Available' : 'Unavailable'}</p><p>Proposals: <strong>{dashboard?.agents.maker.proposals ?? 0}</strong></p></div>
          <div className="panel panel-pink"><h2>Checker Agent</h2><p className="lede">{dashboard?.agents.checker.available ? 'Available' : 'Unavailable'}</p><p>Verified: <strong>{dashboard?.agents.checker.verified ?? 0}</strong> · Rejected: <strong>{dashboard?.agents.checker.rejected ?? 0}</strong></p></div>
          <div className="panel panel-green"><h2>Bloxchain Account</h2><p className="lede">{dashboard?.agents.broadcaster.available ? 'Connected' : 'Pending connection'}</p><p>Pending: <strong>{dashboard?.agents.broadcaster.pending ?? 0}</strong></p></div>
        </div>
        <div className="workspace-actions"><button className="btn btn-yellow" onClick={() => navigate('treasury')}>Manage Treasury</button></div>
      </section>

      <section className="workspace-view" hidden={view !== 'treasury'}>
        <header className="workspace-heading"><div><p className="workspace-eyebrow">TREASURY</p><h2>Treasury Management</h2><p>Manage your programmable financial infrastructure.</p></div></header>
        <Setup embedded onClose={() => navigate('vendors')} />
      </section>

      <section className="workspace-view" hidden={view !== 'vendors'}>
        <header className="workspace-heading"><div><p className="workspace-eyebrow">TRUSTED REGISTRY</p><h2>Trusted Vendors</h2><p>Maintain verified financial identities and payment information.</p></div></header>
        <div className="panels">
          <form className="panel panel-green" onSubmit={(e) => { e.preventDefault(); void registerVendor(new FormData(e.currentTarget)); }}>
            <h2>Add Vendor</h2><label className="label">Vendor name<input className="input" name="name" required /></label><label className="label">Vendor wallet<input className="input" name="address" required placeholder="0x…" /></label><label className="label">Vendor ID<input className="input" name="vendorId" placeholder="VEN-001" /></label><label className="label">Payment limit (wei)<input className="input" name="paymentLimitWei" required defaultValue="10000000000000000" /></label><button className="btn btn-yellow" type="submit">Register trusted vendor</button>
          </form>
          <div className="panel"><h2>Registered vendors</h2>{(app?.vendors ?? []).map((v) => <div className="vendor" key={v.id}><div><strong>{v.name}</strong><span className="mono">{v.address}</span></div><span className="badge green">Verified</span></div>)}</div>
        </div>
        <div className="workspace-actions"><button className="btn btn-yellow" onClick={() => navigate('invoices')}>Process Vendor Invoice</button></div>
      </section>

      <section className="workspace-view" hidden={view !== 'invoices'}>
        <header className="workspace-heading"><div><p className="workspace-eyebrow">INVOICE MANAGEMENT</p><h2>Invoice Management</h2><p>Upload, process and independently verify financial requests.</p></div></header>
        <div className="panels">
          <div className="panel panel-yellow"><h2>Upload Invoice</h2><p>PDF extraction and receipt processing.</p><input className="input" type="file" accept="application/pdf,.pdf" disabled={uploadBusy} onChange={(e) => void uploadPdfs(e.currentTarget.files, false)} /></div>
          <div className="panel panel-pink"><h2>Batch Upload</h2><p>Select up to 20 PDFs for isolated processing.</p><input className="input" type="file" accept="application/pdf,.pdf" multiple disabled={uploadBusy} onChange={(e) => void uploadPdfs(e.currentTarget.files, true)} /></div>
        </div>
        <Board rows={desk.rows} live={live} loaded={loaded} filter={filter} query={query} selectedId={selectedId} onFilter={setFilter} onQuery={setQuery} onSelect={(id) => { select(id); navigate('agents'); }} />
      </section>

      <section className="workspace-view" hidden={view !== 'agents'}>
        <header className="workspace-heading"><div><p className="workspace-eyebrow">AGENT DESK</p><h2>Independent Financial Intelligence</h2><p>Maker proposals and Checker verification.</p></div><button className="btn btn-yellow" disabled={busy || !loaded} onClick={runAll}>{runLabel}</button></header>
        <main className="work"><Board rows={desk.rows} live={live} loaded={loaded} filter={filter} query={query} selectedId={selectedId} onFilter={setFilter} onQuery={setQuery} onSelect={select} /><Detail ref={detailRef} row={selectedRow} app={app} live={live} busy={busy} error={detailError} tab={detailTab} onTab={setDetailTab} onAct={act} /></main>
      </section>

      <section className="workspace-view" hidden={view !== 'approvals'}>
        <header className="workspace-heading"><div><p className="workspace-eyebrow">PAYMENT AUTHORIZATION</p><h2>Payment Authorization</h2><p>Independently verified financial requests.</p></div></header>
        <main className="work"><Board rows={desk.rows} live={live} loaded={loaded} filter="passed" query="" selectedId={selectedId} onFilter={setFilter} onQuery={setQuery} onSelect={select} /><Detail ref={detailRef} row={selectedRow} app={app} live={live} busy={busy} error={detailError} tab="next" onTab={setDetailTab} onAct={act} /></main>
      </section>

      <section className="workspace-view" hidden={view !== 'transactions'}><header className="workspace-heading"><div><p className="workspace-eyebrow">BLOCKCHAIN EXECUTION</p><h2>Transactions</h2><p>Actual submission and settlement outcomes.</p></div></header><Panels app={app} desk={desk} live={live} busy={busy} onRefusal={runRefusal} onCopyEvidence={() => copyText(evidenceMarkdown(desk), 'Evidence table')} onCopy={copyText} /></section>

      <section className="workspace-view" hidden={view !== 'security'}><header className="workspace-heading"><div><p className="workspace-eyebrow">SECURITY CENTER</p><h2>Security</h2><p>Independent rejection evidence and blocked financial risk.</p></div></header><Panels app={app} desk={desk} live={live} busy={busy} onRefusal={runRefusal} onCopyEvidence={() => copyText(evidenceMarkdown(desk), 'Evidence table')} onCopy={copyText} /></section>

      <section className="workspace-view" hidden={view !== 'audit'}><header className="workspace-heading"><div><p className="workspace-eyebrow">ACCOUNTABILITY</p><h2>Audit History</h2><p>Chronological financial processing evidence.</p></div><button className="btn" onClick={() => void refreshAudit()}>Refresh audit</button></header><div className="panel"><ol className="timeline">{audit.length ? audit.map((item) => <li key={item.id}><div className="when">{item.createdAt.slice(0,19).replace('T',' ')} · Invoice {item.invoiceId}</div><strong>{item.state}</strong>{item.detail ? <div className="soft">{item.detail}</div> : null}{item.txHash ? <a className="mono" href={`https://sepolia.etherscan.io/tx/${item.txHash}`} target="_blank" rel="noopener">{item.txHash}</a> : null}</li>) : <li className="empty">No audit events recorded yet.</li>}</ol></div></section>

      <AddInvoiceDialog open={dialogOpen} vendors={app?.vendors ?? []} onClose={() => setDialogOpen(false)} onSubmit={addInvoice} />
      <Toasts items={toasts} onDismiss={dismissToast} />
    </div>
  );
}

function WorkspaceNav({ view, onNavigate }: { view: WorkspaceView; onNavigate: (view: WorkspaceView) => void }) {
  return (
    <nav className="workspace-nav" aria-label="Workspace pages">
      {WORKSPACE_VIEWS.map((item, index) => (
        <button key={item.id} type="button" className={`workspace-nav-item${view === item.id ? ' is-active' : ''}`} aria-current={view === item.id ? 'page' : undefined} onClick={() => onNavigate(item.id)}>
          <span className="workspace-nav-index">{String(index + 1).padStart(2, '0')}</span><span>{item.label}</span>
        </button>
      ))}
    </nav>
  );
}
