import { db, nowIso } from './db.js';

export const PAYMENT_STATES = [
  'RECEIVED',
  'PARSED',
  'PROPOSED',
  'PENDING_APPROVAL',
  'APPROVED',
  'AUTHORIZED',
  'SIGNED',
  'WAITING_TIMELOCK',
  'SUBMITTED',
  'CONFIRMED',
  'PAID',
  'REJECTED',
  'CANCELLED',
  'EXPIRED',
  'FAILED',
] as const;

export type PaymentLifecycleState = (typeof PAYMENT_STATES)[number];

export function ensureLifecycleSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS payment_lifecycle (
      invoice_id INTEGER PRIMARY KEY REFERENCES invoices(id),
      state TEXT NOT NULL,
      detail TEXT,
      tx_hash TEXT,
      block_number TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_audit (
      id INTEGER PRIMARY KEY,
      invoice_id INTEGER NOT NULL REFERENCES invoices(id),
      state TEXT NOT NULL,
      actor TEXT,
      detail TEXT,
      tx_hash TEXT,
      created_at TEXT NOT NULL
    );
  `);
}

export function setPaymentState(invoiceId: number, state: PaymentLifecycleState, detail?: string, txHash?: string, blockNumber?: string): void {
  ensureLifecycleSchema();
  if (!PAYMENT_STATES.includes(state)) throw new Error(`Unknown payment lifecycle state: ${state}`);
  db.transaction(() => {
    db.prepare(
      `INSERT INTO payment_lifecycle (invoice_id, state, detail, tx_hash, block_number, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(invoice_id) DO UPDATE SET state=excluded.state, detail=excluded.detail,
       tx_hash=COALESCE(excluded.tx_hash, payment_lifecycle.tx_hash),
       block_number=COALESCE(excluded.block_number, payment_lifecycle.block_number), updated_at=excluded.updated_at`,
    ).run(invoiceId, state, detail ?? null, txHash ?? null, blockNumber ?? null, nowIso());
    db.prepare(
      `INSERT INTO payment_audit (invoice_id, state, actor, detail, tx_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(invoiceId, state, null, detail ?? null, txHash ?? null, nowIso());
  })();
}

export function getPaymentLifecycle(invoiceId: number): { state: PaymentLifecycleState; detail: string | null; txHash: string | null; blockNumber: string | null; updatedAt: string } | null {
  ensureLifecycleSchema();
  const row = db.prepare(`SELECT * FROM payment_lifecycle WHERE invoice_id = ?`).get(invoiceId) as { state: PaymentLifecycleState; detail: string | null; tx_hash: string | null; block_number: string | null; updated_at: string } | undefined;
  if (!row) return null;
  return { state: row.state, detail: row.detail, txHash: row.tx_hash, blockNumber: row.block_number, updatedAt: row.updated_at };
}

export function listPaymentAudit(invoiceId?: number): Array<{ id: number; invoiceId: number; state: PaymentLifecycleState; actor: string | null; detail: string | null; txHash: string | null; createdAt: string }> {
  ensureLifecycleSchema();
  const rows = invoiceId
    ? db.prepare(`SELECT * FROM payment_audit WHERE invoice_id = ? ORDER BY id DESC`).all(invoiceId)
    : db.prepare(`SELECT * FROM payment_audit ORDER BY id DESC LIMIT 200`).all();
  return (rows as Array<{ id: number; invoice_id: number; state: PaymentLifecycleState; actor: string | null; detail: string | null; tx_hash: string | null; created_at: string }>).map((row) => ({
    id: row.id,
    invoiceId: row.invoice_id,
    state: row.state,
    actor: row.actor,
    detail: row.detail,
    txHash: row.tx_hash,
    createdAt: row.created_at,
  }));
}
