/**
 * Local web server for the Four Eyes desk.
 *
 * It listens on 127.0.0.1 only. It holds the two agent keys, so it must
 * never be exposed to a network.
 */
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import multer from 'multer';
import path from 'node:path';
import { PDFParse } from 'pdf-parse';
import { chainConfigured, checkerAddress, makerAddress, readChainState, shortError, type ChainState } from './chain.js';
import { addressUrl, config, ROOT, SIGNED_DIR } from './config.js';
import { signApprovalFile, verify } from './checker.js';
import { createSchema, db, type VendorRow } from './db.js';
import {
  addInvoice,
  decideAll,
  deskRow,
  listDesk,
  listEvidence,
  recordSettleLink,
  refreshAllStatuses,
  refreshStatus,
  resetDesk,
  results,
  runRefusalTest,
  type RefusalKind,
} from './desk.js';
import { modelConfigured } from './extract.js';
import { postOnChain, propose } from './maker.js';
import { seed } from './seed.js';
import { ensureLifecycleSchema, getPaymentLifecycle, listPaymentAudit, setPaymentState } from './lifecycle.js';
import { ensureVendorManagementSchema, listVendors, registerVendor, setVendorEnabled, updateVendorAddress } from './vendorService.js';

createSchema();
if ((db.prepare('SELECT COUNT(*) AS n FROM invoices').get() as { n: number }).n === 0) seed();
ensureVendorManagementSchema();
ensureLifecycleSchema();

// Two dashboards share this API:
//   web/dist   the React dashboard, present after "npm run build"
//   public     the classic dashboard (no build step), always at /classic
// Until the React build exists, the classic dashboard is also served at /.
const WEB_DIST = path.join(ROOT, 'web', 'dist');
const CLASSIC_DIR = path.join(ROOT, 'public');
const hasReactBuild = fs.existsSync(path.join(WEB_DIST, 'index.html'));

const app = express();
app.use(express.json({ limit: '64kb' }));
app.use('/classic', express.static(CLASSIC_DIR));
app.use(express.static(hasReactBuild ? WEB_DIST : CLASSIC_DIR));

type Handler = (req: Request, res: Response) => Promise<unknown> | unknown;
const route = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => {
  Promise.resolve()
    .then(() => fn(req, res))
    .then((body) => {
      if (!res.headersSent) res.json(body ?? { ok: true });
    })
    .catch(next);
};

const invoiceId = (req: Request): number => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw new Error('Bad invoice id.');
  return id;
};

interface PreflightItem {
  label: string;
  /** true = ready, false = needs fixing, null = cannot tell yet */
  ok: boolean | null;
  detail: string;
}

/** A plain checklist of everything that must be true before an on-chain run. */
function preflight(chain: ChainState | null, chainError: string | null): PreflightItem[] {
  const maker = makerAddress();
  const checker = checkerAddress();
  const items: PreflightItem[] = [];
  const configured = chainConfigured();

  items.push({
    label: 'RPC_URL and ACCOUNT_ADDRESS are set',
    ok: configured,
    detail: configured ? 'Found in .env.' : 'Copy .env.example to .env and fill both in.',
  });
  items.push({
    label: 'The account answers on Sepolia',
    ok: configured ? Boolean(chain) : null,
    detail: chain ? `Protocol ${chain.protocolVersion ?? 'unknown'}, owner ${chain.owner ?? 'unread'}.` : chainError ?? 'Waiting for .env.',
  });
  items.push({
    label: 'Maker key is set',
    ok: Boolean(maker),
    detail: maker ?? 'Add MAKER_PRIVATE_KEY to .env (a test wallet).',
  });
  items.push({
    label: 'Checker key is set',
    ok: Boolean(checker),
    detail: checker ?? 'Add CHECKER_PRIVATE_KEY to .env (a test wallet).',
  });
  items.push({
    label: 'Maker and Checker are different wallets',
    ok: maker && checker ? maker !== checker : null,
    detail: maker && checker ? (maker !== checker ? 'Two keys, two addresses.' : 'Both keys are the same wallet.') : 'Needs both keys.',
  });
  items.push({
    label: 'Maker holds a role on the account',
    ok: chain?.maker ? chain.maker.roles.length > 0 : null,
    detail: chain?.maker ? chain.maker.roles.join(', ') || 'No role yet. Add the Maker address to the MAKER role in the Platform.' : 'Needs the account and the Maker key.',
  });
  items.push({
    label: 'Checker holds a role on the account',
    ok: chain?.checker ? chain.checker.roles.length > 0 : null,
    detail: chain?.checker ? chain.checker.roles.join(', ') || 'No role yet. Add the Checker address to the CHECKER role in the Platform.' : 'Needs the account and the Checker key.',
  });
  const agents = [chain?.maker?.address, chain?.checker?.address].filter(Boolean) as string[];
  const protectedHolders = chain ? [chain.owner, chain.recovery, ...chain.broadcasters].filter(Boolean) : [];
  items.push({
    label: 'No agent holds Owner, Broadcaster or Recovery',
    ok: chain && agents.length ? !agents.some((a) => protectedHolders.includes(a as never)) : null,
    detail: chain && agents.length ? 'Agents hold custom roles only.' : 'Needs the account and the agent keys.',
  });
  items.push({
    label: 'The account holds test ETH to pay out',
    ok: chain ? BigInt(chain.accountBalanceWei) > 0n : null,
    detail: chain ? `${chain.accountBalanceWei} wei.` : 'Needs the account.',
  });
  items.push({
    label: 'The Maker wallet has gas',
    ok: chain?.maker ? BigInt(chain.maker.balanceWei) > 0n : null,
    detail: chain?.maker ? `${chain.maker.balanceWei} wei.` : 'Needs the account and the Maker key.',
  });
  return items;
}

app.get('/api/state', route(async () => {
  const vendors = db.prepare('SELECT * FROM vendors ORDER BY id').all() as VendorRow[];
  let chain: ChainState | null = null;
  let chainError: string | null = null;
  if (chainConfigured()) {
    try {
      chain = await readChainState();
    } catch (err) {
      chainError = shortError(err);
    }
  }
  return {
    mode: chainConfigured() ? 'onchain' : 'simulation',
    extractor: modelConfigured() ? `model (${config.llm.model})` : 'text parser',
    modelConfigured: modelConfigured(),
    account: config.accountAddress ?? null,
    accountUrl: config.accountAddress ? addressUrl(config.accountAddress) : null,
    platformUrl: config.accountAddress ? `https://bloxchain.app/workspace/11155111/${config.accountAddress}` : null,
    makerAddress: makerAddress() ?? null,
    checkerAddress: checkerAddress() ?? null,
    weiPerUsd: config.weiPerUsd.toString(),
    vendors,
    chain,
    chainError,
    preflight: preflight(chain, chainError),
  };
}));

app.get('/api/desk', route(() => ({ rows: listDesk(), results: results(), evidence: listEvidence() })));
app.get('/api/invoices/:id', route((req) => deskRow(invoiceId(req))));
app.post('/api/invoices', route((req) => addInvoice(String(req.body?.text ?? ''))));

app.post('/api/invoices/:id/propose', route(async (req) => { await propose(invoiceId(req)); return deskRow(invoiceId(req)); }));
app.post('/api/invoices/:id/post', route(async (req) => { await postOnChain(invoiceId(req)); return deskRow(invoiceId(req)); }));
app.post('/api/invoices/:id/verify', route(async (req) => { await verify(invoiceId(req)); return deskRow(invoiceId(req)); }));
app.post('/api/invoices/:id/sign', route(async (req) => { await signApprovalFile(invoiceId(req)); return deskRow(invoiceId(req)); }));
app.post('/api/invoices/:id/refresh', route((req) => refreshStatus(invoiceId(req))));
app.post('/api/invoices/:id/settle-link', route((req) => recordSettleLink(invoiceId(req), String(req.body?.hash ?? ''))));

app.get('/api/invoices/:id/file', route((req, res) => {
  const row = deskRow(invoiceId(req));
  const name = row.verdict?.signed_file;
  if (!name) throw new Error('No signed file exists for this invoice.');
  const full = path.join(SIGNED_DIR, path.basename(name));
  if (!fs.existsSync(full)) throw new Error('The signed file is no longer on disk. Sign again.');
  res.download(full, path.basename(name));
}));

app.post('/api/decide-all', route(async () => { await decideAll(); return { ok: true }; }));
app.post('/api/refresh-all', route(() => refreshAllStatuses()));
app.post('/api/reset', route(() => { resetDesk(); return { ok: true }; }));

app.post('/api/refusal-tests/:kind', route((req) => {
  const kind = String(req.params.kind) as RefusalKind;
  if (!['maker-approves', 'checker-approves-early', 'checker-requests'].includes(kind)) throw new Error('Unknown test.');
  return runRefusalTest(kind, req.body?.txId ? String(req.body.txId) : undefined);
}));

app.get('/api/dashboard', route(async () => {
  const rows = listDesk();
  const rejected = rows.filter((row) => row.verdict && !row.verdict.passed).length;
  const approved = rows.filter((row) => row.verdict?.passed).length;
  const successful = rows.filter((row) => row.proposal?.chain_status === 'COMPLETED').length;
  const blockedCents = rows.filter((row) => row.verdict && !row.verdict.passed).reduce((sum, row) => sum + (row.proposal?.amount_cents ?? 0), 0);
  let treasuryBalanceWei: string | null = null;
  if (chainConfigured()) { try { treasuryBalanceWei = (await readChainState()).accountBalanceWei; } catch { treasuryBalanceWei = null; } }
  return {
    metrics: { totalInvoices: rows.length, pendingApprovals: rows.filter((row) => row.verdict?.passed && row.proposal?.chain_status !== 'COMPLETED').length, approvedInvoices: approved, successfulPayments: successful, rejectedInvoices: rejected, blockedRequests: rejected, blockedRequestedCents: blockedCents, treasuryBalanceWei },
    agents: {
      maker: { available: Boolean(makerAddress()), proposals: rows.filter((row) => row.proposal).length, lastActivity: rows.find((row) => row.proposal)?.proposal?.created_at ?? null },
      checker: { available: Boolean(checkerAddress()), verified: approved, rejected, lastActivity: rows.find((row) => row.verdict)?.verdict?.created_at ?? null },
      broadcaster: { available: chainConfigured(), pending: rows.filter((row) => row.proposal?.chain_status === 'PENDING').length, successful, failed: rows.filter((row) => row.proposal?.chain_status === 'FAILED').length },
    },
    recent: listPaymentAudit().slice(0, 30),
  };
}));

app.get('/api/vendors', route(() => ({ vendors: listVendors() })));
app.post('/api/vendors', route((req) => ({ vendor: registerVendor({ name: String(req.body?.name ?? ''), address: String(req.body?.address ?? ''), vendorId: typeof req.body?.vendorId === 'string' ? req.body.vendorId : undefined, paymentLimitWei: typeof req.body?.paymentLimitWei === 'string' ? req.body.paymentLimitWei : undefined, riskLevel: req.body?.riskLevel === 'medium' || req.body?.riskLevel === 'high' ? req.body.riskLevel : 'low' }) })));
app.post('/api/vendors/:id/address', route((req) => ({ vendor: updateVendorAddress(Number(req.params.id), String(req.body?.address ?? '')) })));
app.post('/api/vendors/:id/status', route((req) => ({ vendor: setVendorEnabled(Number(req.params.id), Boolean(req.body?.enabled)) })));

app.get('/api/invoices/:id/lifecycle', route((req) => ({ lifecycle: getPaymentLifecycle(invoiceId(req)), audit: listPaymentAudit(invoiceId(req)) })));
app.post('/api/invoices/:id/lifecycle', route((req) => {
  const state = String(req.body?.state ?? '');
  const allowed = ['RECEIVED','PARSED','PROPOSED','PENDING_APPROVAL','APPROVED','AUTHORIZED','SIGNED','WAITING_TIMELOCK','SUBMITTED','CONFIRMED','PAID','REJECTED','CANCELLED','EXPIRED','FAILED'] as const;
  if (!allowed.includes(state as typeof allowed[number])) throw new Error('Unknown payment lifecycle state.');
  setPaymentState(invoiceId(req), state as typeof allowed[number], typeof req.body?.detail === 'string' ? req.body.detail : undefined, typeof req.body?.txHash === 'string' ? req.body.txHash : undefined, typeof req.body?.blockNumber === 'string' ? req.body.blockNumber : undefined);
  return { lifecycle: getPaymentLifecycle(invoiceId(req)), audit: listPaymentAudit(invoiceId(req)) };
}));
app.get('/api/payment-audit', route(() => ({ audit: listPaymentAudit() })));

const pdfUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 20 }, fileFilter: (_req, file, callback) => callback(null, file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) });
async function extractPdfText(buffer: Buffer): Promise<string> {
  const parser = new PDFParse({ data: buffer });
  try { return (await parser.getText()).text.replace(/\r\n/g, '\n').trim(); } finally { await parser.destroy(); }
}
app.post('/api/invoices/pdf', pdfUpload.single('invoice'), route(async (req) => {
  if (!req.file) throw new Error('Choose a PDF invoice to upload.');
  const text = await extractPdfText(req.file.buffer);
  if (text.length < 20) throw new Error(`No readable invoice text was found in ${req.file.originalname}.`);
  const row = addInvoice(text);
  setPaymentState(row.invoice.id, 'RECEIVED', `PDF received: ${req.file.originalname}`);
  setPaymentState(row.invoice.id, 'PARSED', 'PDF text extracted by the backend');
  return deskRow(row.invoice.id);
}));
app.post('/api/invoices/pdf-batch', pdfUpload.array('invoices', 20), route(async (req) => {
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (!files.length) throw new Error('Choose one or more PDF invoices to upload.');
  const rows = [] as ReturnType<typeof deskRow>[];
  const failures: Array<{ file: string; error: string }> = [];
  for (const file of files) {
    try {
      const text = await extractPdfText(file.buffer);
      if (text.length < 20) throw new Error('No readable invoice text was found.');
      const row = addInvoice(text); setPaymentState(row.invoice.id, 'RECEIVED', `PDF received: ${file.originalname}`); setPaymentState(row.invoice.id, 'PARSED', 'PDF text extracted by the backend');
      await propose(row.invoice.id); await verify(row.invoice.id); rows.push(deskRow(row.invoice.id));
    } catch (err) { failures.push({ file: file.originalname, error: shortError(err) }); }
  }
  return { rows, failures };
}));

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  res.status(400).json({ error: shortError(err) });
});

app.listen(config.port, '127.0.0.1', () => {
  console.log(`Four Eyes desk: http://localhost:${config.port}`);
  console.log(
    hasReactBuild
      ? `React dashboard at /, classic dashboard at http://localhost:${config.port}/classic/`
      : 'Classic dashboard at / (run "npm run build" and restart to get the React dashboard)',
  );
  console.log(chainConfigured() ? `On-chain mode, account ${config.accountAddress}` : 'Simulation mode (no chain configured in .env)');
});
