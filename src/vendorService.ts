import { getAddress, isAddress, type Address } from 'viem';
import { db, nowIso, type VendorRow } from './db.js';

export interface VendorRecord {
  id: number;
  vendorId: string;
  name: string;
  address: Address;
  paymentLimitWei: string;
  status: 'verified' | 'disabled';
  riskLevel: 'low' | 'medium' | 'high';
  active: boolean;
}

function tableColumns(table: string): Set<string> {
  return new Set((db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((row) => row.name));
}

export function ensureVendorManagementSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS vendor_audit (
      id INTEGER PRIMARY KEY,
      vendor_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      previous_address TEXT,
      new_address TEXT,
      detail TEXT,
      created_at TEXT NOT NULL
    );
  `);

  const vendorColumns = tableColumns('vendors');
  if (!vendorColumns.has('vendor_code')) db.exec(`ALTER TABLE vendors ADD COLUMN vendor_code TEXT`);
  if (!vendorColumns.has('payment_limit_wei')) db.exec(`ALTER TABLE vendors ADD COLUMN payment_limit_wei TEXT NOT NULL DEFAULT '0'`);
  if (!vendorColumns.has('risk_level')) db.exec(`ALTER TABLE vendors ADD COLUMN risk_level TEXT NOT NULL DEFAULT 'low'`);

  // Existing databases created before vendor limits existed need a safe explicit
  // limit rather than failing every payment or silently allowing unlimited spend.
  db.prepare(`UPDATE vendors SET payment_limit_wei = '10000000000000000'
    WHERE CAST(payment_limit_wei AS TEXT) = '0'`).run();
}

function normalizeVendorAddress(address: string): Address {
  if (!isAddress(address, { strict: false })) throw new Error('Vendor wallet must be a valid Ethereum address.');
  return getAddress(address);
}

export function listVendors(): VendorRecord[] {
  ensureVendorManagementSchema();
  return (db.prepare(`SELECT * FROM vendors ORDER BY id`).all() as Array<VendorRow & { vendor_code?: string; payment_limit_wei?: string; risk_level?: string }>).map((row) => ({
    id: row.id,
    vendorId: row.vendor_code ?? `VEN-${String(row.id).padStart(3, '0')}`,
    name: row.name,
    address: getAddress(row.address),
    paymentLimitWei: row.payment_limit_wei ?? '0',
    status: row.active === 1 ? 'verified' : 'disabled',
    riskLevel: (row.risk_level === 'high' || row.risk_level === 'medium') ? row.risk_level : 'low',
    active: row.active === 1,
  }));
}

export function registerVendor(input: { name: string; address: string; vendorId?: string; paymentLimitWei?: string; riskLevel?: 'low' | 'medium' | 'high' }): VendorRecord {
  ensureVendorManagementSchema();
  const name = input.name.trim();
  if (name.length < 2) throw new Error('Vendor name is required.');
  const address = normalizeVendorAddress(input.address);
  const limit = BigInt(input.paymentLimitWei ?? '0');
  if (limit < 0n) throw new Error('Vendor payment limit cannot be negative.');
  const riskLevel = input.riskLevel ?? 'low';
  const vendorCode = (input.vendorId?.trim() || `VEN-${String(Date.now()).slice(-6)}`).slice(0, 32);
  const result = db.prepare(
    `INSERT INTO vendors (name, address, active, vendor_code, payment_limit_wei, risk_level)
     VALUES (?, ?, 1, ?, ?, ?)`,
  ).run(name, address, vendorCode, limit.toString(), riskLevel);
  db.prepare(
    `INSERT INTO vendor_audit (vendor_id, action, previous_address, new_address, detail, created_at)
     VALUES (?, 'registered', NULL, ?, 'initial registration', ?)`,
  ).run(Number(result.lastInsertRowid), address, nowIso());
  return listVendors().find((vendor) => vendor.id === Number(result.lastInsertRowid))!;
}

export function updateVendorAddress(vendorId: number, address: string): VendorRecord {
  ensureVendorManagementSchema();
  const normalized = normalizeVendorAddress(address);
  const existing = db.prepare(`SELECT * FROM vendors WHERE id = ?`).get(vendorId) as (VendorRow & { vendor_code?: string; payment_limit_wei?: string; risk_level?: string }) | undefined;
  if (!existing) throw new Error('Vendor not found.');
  db.transaction(() => {
    db.prepare(`UPDATE vendors SET address = ? WHERE id = ?`).run(normalized, vendorId);
    db.prepare(
      `INSERT INTO vendor_audit (vendor_id, action, previous_address, new_address, detail, created_at)
       VALUES (?, 'address_changed', ?, ?, 'wallet address updated', ?)`,
    ).run(vendorId, existing.address, normalized, nowIso());
  })();
  return listVendors().find((vendor) => vendor.id === vendorId)!;
}

export function setVendorEnabled(vendorId: number, enabled: boolean): VendorRecord {
  ensureVendorManagementSchema();
  const existing = db.prepare(`SELECT id FROM vendors WHERE id = ?`).get(vendorId);
  if (!existing) throw new Error('Vendor not found.');
  db.transaction(() => {
    db.prepare(`UPDATE vendors SET active = ? WHERE id = ?`).run(enabled ? 1 : 0, vendorId);
    db.prepare(
      `INSERT INTO vendor_audit (vendor_id, action, previous_address, new_address, detail, created_at)
       VALUES (?, ?, NULL, NULL, 'status changed', ?)`,
    ).run(vendorId, enabled ? 'enabled' : 'disabled', nowIso());
  })();
  return listVendors().find((vendor) => vendor.id === vendorId)!;
}
