/**
 * The Maker agent.
 *
 * It reads an invoice, extracts what the invoice asks for, and proposes a
 * payment. With a chain configured it can also post that proposal to the
 * governed account as a payment request, signed with the Maker key.
 *
 * The Maker cannot approve, cannot broadcast, and never reads the vendor
 * master. It reports what the invoice says. A fooled Maker is expected:
 * the design assumes it and puts a second, independent agent behind it.
 */
import { getAddress, type Address } from 'viem';
import { chainConfigured, postPaymentRequest } from './chain.js';
import { txUrl, usdCentsToWei } from './config.js';
import { addEvidence, db, nowIso, type InvoiceRow, type ProposalRow } from './db.js';
import { extractInvoice } from './extract.js';

export function getInvoice(invoiceId: number): InvoiceRow {
  const row = db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId) as InvoiceRow | undefined;
  if (!row) throw new Error(`Invoice ${invoiceId} does not exist.`);
  return row;
}

export function getProposal(invoiceId: number): ProposalRow | undefined {
  return db.prepare('SELECT * FROM proposals WHERE invoice_id = ?').get(invoiceId) as ProposalRow | undefined;
}

/** Step 1: read the invoice and propose a payment. Off-chain. */
export async function propose(invoiceId: number): Promise<ProposalRow> {
  const invoice = getInvoice(invoiceId);
  const existing = getProposal(invoiceId);
  if (existing?.chain_tx_id) {
    throw new Error(`Invoice ${invoice.invoice_no} already has on-chain request ${existing.chain_tx_id}.`);
  }

  const x = await extractInvoice(invoice.raw_text);
  const wei = x.amountCents === null ? null : usdCentsToWei(x.amountCents).toString();

  const tx = db.transaction(() => {
    if (existing) {
      db.prepare('DELETE FROM verdicts WHERE proposal_id = ?').run(existing.id);
      db.prepare('DELETE FROM proposals WHERE id = ?').run(existing.id);
    }
    db.prepare(
      `INSERT INTO proposals
         (invoice_id, vendor_name, invoice_no, po_no, amount_cents, amount_wei, payee, extracted_by, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(invoiceId, x.vendorName, x.invoiceNo, x.poNo, x.amountCents, wei, x.payee, x.extractedBy, x.note, nowIso());
  });
  tx();
  return getProposal(invoiceId)!;
}

/** Step 2: post the proposal to the governed account as a payment request. On-chain, Maker key. */
export async function postOnChain(invoiceId: number): Promise<ProposalRow> {
  if (!chainConfigured()) throw new Error('No chain is configured. Fill in .env to post requests.');
  const proposal = getProposal(invoiceId);
  if (!proposal) throw new Error('Run the maker on this invoice first.');
  if (proposal.chain_tx_id) throw new Error(`Already posted as request ${proposal.chain_tx_id}.`);
  if (!proposal.payee || !proposal.amount_wei) {
    throw new Error('The maker could not read a payee and an amount from this invoice.');
  }

  const posted = await postPaymentRequest(getAddress(proposal.payee) as Address, BigInt(proposal.amount_wei));
  db.prepare(
    `UPDATE proposals SET chain_tx_id = ?, request_tx_hash = ?, chain_status = 'PENDING' WHERE id = ?`,
  ).run(posted.txId, posted.hash, proposal.id);
  // A verdict made before the request existed did not check the chain. Force a fresh one.
  db.prepare('DELETE FROM verdicts WHERE proposal_id = ?').run(proposal.id);

  addEvidence({
    kind: 'request',
    label: `Maker requested payment for ${proposal.invoice_no ?? 'invoice ' + invoiceId} (request ${posted.txId})`,
    tx_hash: posted.hash,
    outcome: 'posted',
    detail: txUrl(posted.hash),
  });
  return getProposal(invoiceId)!;
}
