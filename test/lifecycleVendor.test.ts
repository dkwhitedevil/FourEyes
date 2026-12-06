import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PAYMENT_STATES,
  ensureLifecycleSchema,
  getPaymentLifecycle,
  listPaymentAudit,
  setPaymentState,
} from '../src/lifecycle.js';
import {
  ensureVendorManagementSchema,
  listVendors,
  registerVendor,
  setVendorEnabled,
  updateVendorAddress,
} from '../src/vendorService.js';
import { db } from '../src/db.js';

const OLD = '0x4d87991F683894DEdd36eec931F533a951dDAf2c';
const NEW = '0x930F8F33d6D85e60e4430d39aeFF23A4Da7B795B';

test('vendor registry creates, updates, disables and retains address audit history', () => {
  ensureVendorManagementSchema();
  db.prepare(`DELETE FROM vendor_audit`).run();
  db.prepare(`DELETE FROM vendors WHERE name = 'Test Vendor'`).run();

  const vendor = registerVendor({ name: 'Test Vendor', address: OLD, vendorId: 'VEN-TEST', paymentLimitWei: '5000', riskLevel: 'low' });
  assert.equal(vendor.address, OLD);
  assert.equal(vendor.paymentLimitWei, '5000');
  assert.equal(vendor.status, 'verified');

  const changed = updateVendorAddress(vendor.id, NEW);
  assert.equal(changed.address, NEW);
  const disabled = setVendorEnabled(vendor.id, false);
  assert.equal(disabled.status, 'disabled');

  const audit = db.prepare(`SELECT action, previous_address, new_address FROM vendor_audit WHERE vendor_id = ? ORDER BY id`).all(vendor.id) as Array<{ action: string; previous_address: string | null; new_address: string | null }>;
  assert.deepEqual(audit.map((row) => row.action), ['registered', 'address_changed', 'disabled']);
  assert.equal(audit[1]?.previous_address, OLD);
  assert.equal(audit[1]?.new_address, NEW);

  db.prepare(`DELETE FROM vendor_audit WHERE vendor_id = ?`).run(vendor.id);
  db.prepare(`DELETE FROM vendors WHERE id = ?`).run(vendor.id);
});

test('vendor registry rejects invalid wallet or negative limits', () => {
  ensureVendorManagementSchema();
  assert.throws(() => registerVendor({ name: 'Bad Vendor', address: '0x1234' }), /valid Ethereum address/);
  assert.throws(() => registerVendor({ name: 'Bad Vendor', address: OLD, paymentLimitWei: '-1' }), /negative/);
  assert.throws(() => registerVendor({ name: 'Bad Vendor', address: OLD, paymentLimitWei: 'not-a-number' }), /BigInt|Invalid/i);
});

test('payment lifecycle accepts known states and records audit transitions', () => {
  ensureLifecycleSchema();
  const invoice = db.prepare(`INSERT INTO invoices (invoice_no, raw_text, received_at, truth_bad, truth_kind, origin)
    VALUES (?, ?, ?, 0, NULL, 'manual')`).run('TEST-LIFECYCLE-1', 'Test invoice', '2026-12-06T00:00:00.000Z');
  const invoiceId = Number(invoice.lastInsertRowid);

  setPaymentState(invoiceId, 'RECEIVED', 'invoice received');
  setPaymentState(invoiceId, 'PROPOSED', 'maker proposal', '0xabc');
  setPaymentState(invoiceId, 'PENDING_APPROVAL', 'waiting for checker');

  const lifecycle = getPaymentLifecycle(invoiceId);
  assert.equal(lifecycle?.state, 'PENDING_APPROVAL');
  const audit = listPaymentAudit(invoiceId);
  assert.deepEqual(audit.map((entry) => entry.state), ['PENDING_APPROVAL', 'PROPOSED', 'RECEIVED']);

  assert.equal(PAYMENT_STATES.includes('PAID'), true);
  assert.throws(() => setPaymentState(invoiceId, 'NOT_A_STATE' as 'PAID'), /Unknown payment lifecycle state/);

  db.prepare(`DELETE FROM payment_audit WHERE invoice_id = ?`).run(invoiceId);
  db.prepare(`DELETE FROM payment_lifecycle WHERE invoice_id = ?`).run(invoiceId);
  db.prepare(`DELETE FROM invoices WHERE id = ?`).run(invoiceId);
});
