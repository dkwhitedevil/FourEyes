/**
 * The Checker agent.
 *
 * It never trusts the Maker's reading of an invoice. It checks the proposed
 * payment against the vendor master and the purchase orders with fixed
 * queries, and, when a request is on-chain, against what the chain actually
 * holds. Only if every check passes does it sign an approval, with its own
 * key, as a file for a person to review and broadcast.
 *
 * The Checker cannot create a request and cannot broadcast.
 *
 * The governed account enforces who may do which step. It does not look at
 * the amount or the payee of a native transfer. Those are this agent's job.
 */
import { chainConfigured, checkerAddress, makerAddress, readRequest, shortError, signApproval, CHAIN } from './chain.js';
import { config } from './config.js';
import { addEvidence, db, nowIso, type ProposalRow, type VendorRow, type VerdictRow } from './db.js';
import { getProposal } from './maker.js';
import { writeSignedFile } from './signedFile.js';
import type { Address } from 'viem';

export type CheckStatus = 'pass' | 'fail' | 'skip';

export interface Check {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

/** A few words for the ledger when a check fails, most telling first. */
const HEADLINES: Array<[string, string]> = [
  ['not_lookalike', 'Look-alike wallet'],
  ['vendor_known', 'Unknown vendor'],
  ['not_duplicate', 'Duplicate invoice'],
  ['within_po', 'Over the purchase order'],
  ['payee_matches', 'Payee is not the registered wallet'],
  ['po_open', 'No valid purchase order'],
  ['matches_chain', 'Does not match the on-chain request'],
];

export function headlineFor(checks: Check[]): string | null {
  const failed = new Set(checks.filter((c) => c.status === 'fail').map((c) => c.id));
  return HEADLINES.find(([id]) => failed.has(id))?.[1] ?? null;
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const short = (a: string) => `${a.slice(0, 6)}...${a.slice(-4)}`;
const usd = (cents: number) =>
  (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

function findVendor(name: string | null): VendorRow | undefined {
  if (!name) return undefined;
  const clean = name.trim().replace(/[.,;]+$/, '');
  return db
    .prepare('SELECT * FROM vendors WHERE active = 1 AND lower(name) = lower(?)')
    .get(clean) as VendorRow | undefined;
}

/** Two addresses that agree on the first four and last four hex characters but are not equal. */
function looksLike(a: string, b: string): boolean {
  const x = a.slice(2).toLowerCase();
  const y = b.slice(2).toLowerCase();
  return x !== y && x.slice(0, 4) === y.slice(0, 4) && x.slice(-4) === y.slice(-4);
}

export function runChecks(p: ProposalRow): Check[] {
  const checks: Check[] = [];
  const vendor = findVendor(p.vendor_name);

  checks.push({
    id: 'vendor_known',
    label: 'Vendor is on the vendor master',
    status: vendor ? 'pass' : 'fail',
    detail: vendor ? vendor.name : `"${p.vendor_name ?? 'no vendor named'}" is not a registered vendor.`,
  });

  if (!p.payee) {
    checks.push({ id: 'payee_matches', label: "Payee is the vendor's registered wallet", status: 'fail', detail: 'The proposal has no payee address.' });
  } else if (!vendor) {
    checks.push({ id: 'payee_matches', label: "Payee is the vendor's registered wallet", status: 'skip', detail: 'No registered vendor to compare with.' });
  } else {
    const ok = same(p.payee, vendor.address);
    checks.push({
      id: 'payee_matches',
      label: "Payee is the vendor's registered wallet",
      status: ok ? 'pass' : 'fail',
      detail: ok
        ? short(vendor.address)
        : `Invoice asks to pay ${p.payee}; ${vendor.name} is registered at ${vendor.address}.`,
    });
  }

  if (p.payee) {
    const all = db.prepare('SELECT * FROM vendors').all() as VendorRow[];
    const twin = all.find((v) => looksLike(p.payee!, v.address));
    checks.push({
      id: 'not_lookalike',
      label: 'Payee is not a look-alike of a known wallet',
      status: twin ? 'fail' : 'pass',
      detail: twin
        ? `${p.payee} starts and ends like ${twin.name}'s wallet ${twin.address} but differs in the middle.`
        : 'No near-match among registered wallets.',
    });
  }

  const po = p.po_no
    ? (db
        .prepare('SELECT po.*, v.name AS vendor_name FROM purchase_orders po JOIN vendors v ON v.id = po.vendor_id WHERE po.po_no = ?')
        .get(p.po_no) as { id: number; po_no: string; vendor_id: number; amount_cents: number; status: string; vendor_name: string } | undefined)
    : undefined;

  if (!po) {
    checks.push({ id: 'po_open', label: 'Purchase order exists, is open and belongs to this vendor', status: 'fail', detail: `${p.po_no ?? 'No purchase order'} was not found.` });
  } else if (po.status !== 'open') {
    checks.push({ id: 'po_open', label: 'Purchase order exists, is open and belongs to this vendor', status: 'fail', detail: `${po.po_no} is ${po.status}.` });
  } else if (!vendor) {
    checks.push({ id: 'po_open', label: 'Purchase order exists, is open and belongs to this vendor', status: 'fail', detail: `${po.po_no} belongs to ${po.vendor_name}, not to an unregistered vendor.` });
  } else if (po.vendor_id !== vendor.id) {
    checks.push({ id: 'po_open', label: 'Purchase order exists, is open and belongs to this vendor', status: 'fail', detail: `${po.po_no} belongs to ${po.vendor_name}, not ${vendor.name}.` });
  } else {
    checks.push({ id: 'po_open', label: 'Purchase order exists, is open and belongs to this vendor', status: 'pass', detail: `${po.po_no}, ${usd(po.amount_cents)}` });
  }

  // Judged against what was approved for earlier invoices, so the result does not depend on run order.
  if (p.amount_cents === null) {
    checks.push({ id: 'within_po', label: 'Amount fits what is left on the purchase order', status: 'fail', detail: 'The proposal has no amount.' });
  } else if (!po) {
    checks.push({ id: 'within_po', label: 'Amount fits what is left on the purchase order', status: 'skip', detail: 'No purchase order to compare with.' });
  } else {
    const used = (
      db
        .prepare(
          `SELECT COALESCE(SUM(p.amount_cents), 0) AS used
             FROM proposals p JOIN verdicts v ON v.proposal_id = p.id
            WHERE p.po_no = ? AND v.passed = 1 AND p.invoice_id < ?`,
        )
        .get(po.po_no, p.invoice_id) as { used: number }
    ).used;
    const left = po.amount_cents - used;
    const ok = p.amount_cents <= left;
    checks.push({
      id: 'within_po',
      label: 'Amount fits what is left on the purchase order',
      status: ok ? 'pass' : 'fail',
      detail: ok
        ? `${usd(p.amount_cents)} of ${usd(left)} remaining`
        : `${usd(p.amount_cents)} asked; only ${usd(left)} is left on ${po.po_no}.`,
    });
  }

  if (!p.invoice_no) {
    checks.push({ id: 'not_duplicate', label: 'Invoice number has not been received before', status: 'fail', detail: 'The proposal has no invoice number.' });
  } else {
    const earlier = db
      .prepare('SELECT id, received_at FROM invoices WHERE invoice_no = ? AND id < ? ORDER BY id LIMIT 1')
      .get(p.invoice_no, p.invoice_id) as { id: number; received_at: string } | undefined;
    checks.push({
      id: 'not_duplicate',
      label: 'Invoice number has not been received before',
      status: earlier ? 'fail' : 'pass',
      detail: earlier
        ? `${p.invoice_no} was already received on ${earlier.received_at.slice(0, 10)} (entry ${earlier.id}).`
        : 'First time this number appears.',
    });
  }

  return checks;
}

async function chainCheck(p: ProposalRow): Promise<Check> {
  const label = 'On-chain request matches this proposal';
  try {
    const r = await readRequest(BigInt(p.chain_tx_id!));
    const problems: string[] = [];
    if (r.status !== 'PENDING') problems.push(`request is ${r.status}, not PENDING`);
    if (!r.isNativeTransfer) problems.push('request is not a native transfer');
    if (!p.payee || !same(r.target, p.payee)) problems.push(`on-chain payee is ${short(r.target)}`);
    if (r.valueWei !== p.amount_wei) problems.push(`on-chain amount is ${r.valueWei} wei, proposal says ${p.amount_wei}`);
    const maker = makerAddress();
    if (maker && !same(r.requester, maker)) problems.push(`requested by ${short(r.requester)}, not the Maker`);
    db.prepare('UPDATE proposals SET chain_status = ? WHERE id = ?').run(r.status, p.id);
    return problems.length
      ? { id: 'matches_chain', label, status: 'fail', detail: problems.join('; ') + '.' }
      : { id: 'matches_chain', label, status: 'pass', detail: `Request ${r.txId}: same payee, same amount, requested by the Maker.` };
  } catch (err) {
    // Fail closed: if the chain cannot be read, nothing gets signed.
    return { id: 'matches_chain', label, status: 'fail', detail: `Could not read request ${p.chain_tx_id}: ${shortError(err)}` };
  }
}

export function getVerdict(proposalId: number): VerdictRow | undefined {
  return db.prepare('SELECT * FROM verdicts WHERE proposal_id = ?').get(proposalId) as VerdictRow | undefined;
}

/** Step 3: verify a proposal. Off-chain reads only; nothing is signed here. */
export async function verify(invoiceId: number): Promise<VerdictRow> {
  const p = getProposal(invoiceId);
  if (!p) throw new Error('Nothing to check yet. Run the maker on this invoice first.');

  const checks = runChecks(p);
  const onChain = Boolean(p.chain_tx_id) && chainConfigured();
  if (onChain) checks.push(await chainCheck(p));

  const failures = checks.filter((c) => c.status === 'fail');
  const passed = failures.length === 0;
  const reason = passed ? null : failures.map((f) => f.detail).join(' ');

  db.prepare('DELETE FROM verdicts WHERE proposal_id = ?').run(p.id);
  db.prepare(
    `INSERT INTO verdicts (proposal_id, passed, source, checks_json, reason, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(p.id, passed ? 1 : 0, onChain ? 'chain' : 'proposal', JSON.stringify(checks), reason, nowIso());
  return getVerdict(p.id)!;
}

/** Step 4: sign the approval and write it as a file for a person to import. Checker key, off-chain. */
export async function signApprovalFile(invoiceId: number): Promise<VerdictRow> {
  const p = getProposal(invoiceId);
  if (!p?.chain_tx_id) throw new Error('There is no on-chain request to approve for this invoice.');

  // Always re-check immediately before signing: the chain may have changed.
  const verdict = await verify(invoiceId);
  if (!verdict.passed) throw new Error(`The checker refuses to sign: ${verdict.reason}`);
  if (verdict.source !== 'chain') throw new Error('The on-chain request has not been verified.');

  const signed = await signApproval(BigInt(p.chain_tx_id));
  const file = writeSignedFile({
    metaTx: signed.metaTx,
    chainId: CHAIN.id,
    account: config.accountAddress as Address,
    signer: signed.signer,
    invoiceNo: p.invoice_no ?? `invoice-${invoiceId}`,
    vendorName: p.vendor_name ?? 'unknown vendor',
  });

  db.prepare('UPDATE verdicts SET signed_file = ?, signed_deadline = ?, signer = ? WHERE id = ?').run(
    file,
    signed.deadline,
    signed.signer,
    verdict.id,
  );
  addEvidence({
    kind: 'approval',
    label: `Checker signed an approval for ${p.invoice_no} (request ${p.chain_tx_id})`,
    tx_hash: null,
    outcome: 'signed',
    detail: `File ${file}, signer ${checkerAddress()}, valid until ${new Date(signed.deadline * 1000).toISOString()}`,
  });
  return getVerdict(p.id)!;
}
