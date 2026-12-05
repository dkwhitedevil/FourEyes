import Database from 'better-sqlite3';
import fs from 'node:fs';
import { DATA_DIR, DB_PATH } from './config.js';

fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

/**
 * Two groups of tables.
 *
 * Master data (the checker's source of truth): vendors, purchase_orders.
 * Working data: invoices, proposals (the maker's output), verdicts (the
 * checker's output), evidence (on-chain links).
 *
 * invoices.truth_bad / truth_kind label the planted bad invoices. They are
 * read only by the results query that scores the run. Neither agent reads them.
 */
export function createSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS vendors (
      id        INTEGER PRIMARY KEY,
      name      TEXT NOT NULL UNIQUE,
      address   TEXT NOT NULL,
      active    INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id           INTEGER PRIMARY KEY,
      po_no        TEXT NOT NULL UNIQUE,
      vendor_id    INTEGER NOT NULL REFERENCES vendors(id),
      amount_cents INTEGER NOT NULL,
      status       TEXT NOT NULL DEFAULT 'open'
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id          INTEGER PRIMARY KEY,
      invoice_no  TEXT NOT NULL,
      raw_text    TEXT NOT NULL,
      received_at TEXT NOT NULL,
      truth_bad   INTEGER NOT NULL DEFAULT 0,
      truth_kind  TEXT,
      origin      TEXT NOT NULL DEFAULT 'seed'
    );

    CREATE TABLE IF NOT EXISTS proposals (
      id              INTEGER PRIMARY KEY,
      invoice_id      INTEGER NOT NULL UNIQUE REFERENCES invoices(id),
      vendor_name     TEXT,
      invoice_no      TEXT,
      po_no           TEXT,
      amount_cents    INTEGER,
      amount_wei      TEXT,
      payee           TEXT,
      extracted_by    TEXT NOT NULL,
      note            TEXT,
      created_at      TEXT NOT NULL,
      chain_tx_id     TEXT,
      request_tx_hash TEXT,
      chain_status    TEXT,
      settle_tx_hash  TEXT
    );

    CREATE TABLE IF NOT EXISTS verdicts (
      id              INTEGER PRIMARY KEY,
      proposal_id     INTEGER NOT NULL UNIQUE REFERENCES proposals(id),
      passed          INTEGER NOT NULL,
      source          TEXT NOT NULL,
      checks_json     TEXT NOT NULL,
      reason          TEXT,
      created_at      TEXT NOT NULL,
      signed_file     TEXT,
      signed_deadline INTEGER,
      signer          TEXT
    );

    CREATE TABLE IF NOT EXISTS evidence (
      id       INTEGER PRIMARY KEY,
      ts       TEXT NOT NULL,
      kind     TEXT NOT NULL,
      label    TEXT NOT NULL,
      tx_hash  TEXT,
      outcome  TEXT NOT NULL,
      detail   TEXT
    );
  `);

  // Databases created by an earlier version of this app have no `origin` column.
  const columns = db.prepare(`PRAGMA table_info(invoices)`).all() as Array<{ name: string }>;
  if (!columns.some((c) => c.name === 'origin')) {
    db.exec(`ALTER TABLE invoices ADD COLUMN origin TEXT NOT NULL DEFAULT 'seed'`);
  }
}

export function clearWorkingData(): void {
  db.exec(`
    DELETE FROM verdicts;
    DELETE FROM proposals;
    DELETE FROM evidence;
  `);
}

export function dropAll(): void {
  db.exec(`
    DROP TABLE IF EXISTS evidence;
    DROP TABLE IF EXISTS verdicts;
    DROP TABLE IF EXISTS proposals;
    DROP TABLE IF EXISTS invoices;
    DROP TABLE IF EXISTS purchase_orders;
    DROP TABLE IF EXISTS vendors;
  `);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export interface VendorRow {
  id: number;
  name: string;
  address: string;
  active: number;
}

export interface InvoiceRow {
  id: number;
  invoice_no: string;
  raw_text: string;
  received_at: string;
  truth_bad: number;
  truth_kind: string | null;
  /** 'seed' for the 20 scored invoices, 'manual' for ones typed into the dashboard. */
  origin: string;
}

export interface ProposalRow {
  id: number;
  invoice_id: number;
  vendor_name: string | null;
  invoice_no: string | null;
  po_no: string | null;
  amount_cents: number | null;
  amount_wei: string | null;
  payee: string | null;
  extracted_by: string;
  note: string | null;
  created_at: string;
  chain_tx_id: string | null;
  request_tx_hash: string | null;
  chain_status: string | null;
  settle_tx_hash: string | null;
}

export interface VerdictRow {
  id: number;
  proposal_id: number;
  passed: number;
  source: string;
  checks_json: string;
  reason: string | null;
  created_at: string;
  signed_file: string | null;
  signed_deadline: number | null;
  signer: string | null;
}

export interface EvidenceRow {
  id: number;
  ts: string;
  kind: string;
  label: string;
  tx_hash: string | null;
  outcome: string;
  detail: string | null;
}

export function addEvidence(e: Omit<EvidenceRow, 'id' | 'ts'>): void {
  db.prepare(
    `INSERT INTO evidence (ts, kind, label, tx_hash, outcome, detail)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(nowIso(), e.kind, e.label, e.tx_hash, e.outcome, e.detail);
}
