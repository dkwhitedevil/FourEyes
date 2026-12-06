import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { parseInvoice } from '../src/extract.js';
import {
  assertDatabaseResetSafe,
  assertIndependentAgentIdentities,
  claimUniqueInvoiceSubmission,
  hasDuplicateInvoiceNumber,
  isAllowedLocalHost,
  isAllowedLocalOrigin,
  paymentFitsPurchaseOrder,
  paymentRequestMismatches,
  purchaseOrderMatchesVendor,
  validatePaymentAmount,
  validateRecipientAddress,
} from '../src/paymentSafety.js';

const MAKER = '0x7A82565951DC384e2b2274D540d8B717a142e804' as const;
const CHECKER = '0x9ff5996EDa68835A21a00c6c293ebAe4564dCC09' as const;
const OWNER = '0x25eFD085E3f1c293D3eAA994769795aaf53d614e' as const;
const RECIPIENT = '0x4d87991F683894DEdd36eec931F533a951dDAf2c' as const;

test('Maker and Checker identities must be independent and non-privileged', () => {
  assert.doesNotThrow(() => assertIndependentAgentIdentities({ maker: MAKER, checker: CHECKER, owner: OWNER }));
  assert.throws(() => assertIndependentAgentIdentities({ maker: MAKER, checker: MAKER }), /different wallets/);
  assert.throws(() => assertIndependentAgentIdentities({ maker: OWNER, checker: CHECKER, owner: OWNER }), /Maker must not hold/);
  assert.throws(() => assertIndependentAgentIdentities({ maker: MAKER, checker: CHECKER, broadcasters: [CHECKER] }), /Checker must not hold/);
});

test('SQLite submission lock allows exactly one request per invoice', () => {
  const database = new Database(':memory:');
  database.exec(`CREATE TABLE payment_submissions (
    invoice_id INTEGER PRIMARY KEY,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`);
  assert.equal(claimUniqueInvoiceSubmission(database, 42, '2026-12-06T00:00:00.000Z'), true);
  assert.equal(claimUniqueInvoiceSubmission(database, 42, '2026-12-06T00:00:01.000Z'), false);
  assert.equal((database.prepare('SELECT COUNT(*) AS count FROM payment_submissions').get() as { count: number }).count, 1);
  database.close();
});

test('reset guard preserves any request, approval, or transaction evidence', () => {
  assert.doesNotThrow(() => assertDatabaseResetSafe({ linkedRequests: 0, signedApprovals: 0, transactionEvidence: 0 }));
  assert.throws(() => assertDatabaseResetSafe({ linkedRequests: 1, signedApprovals: 0, transactionEvidence: 0 }), /reset refused/);
  assert.throws(() => assertDatabaseResetSafe({ linkedRequests: 0, signedApprovals: 1, transactionEvidence: 0 }), /reset refused/);
  assert.throws(() => assertDatabaseResetSafe({ linkedRequests: 0, signedApprovals: 0, transactionEvidence: 1 }), /reset refused/);
});

test('Checker PO validation requires an open order owned by the registered vendor and sufficient balance', () => {
  assert.equal(purchaseOrderMatchesVendor({ vendorId: 1, orderVendorId: 1, orderStatus: 'open' }), true);
  assert.equal(purchaseOrderMatchesVendor({ vendorId: 1, orderVendorId: 2, orderStatus: 'open' }), false);
  assert.equal(purchaseOrderMatchesVendor({ vendorId: 1, orderVendorId: 1, orderStatus: 'closed' }), false);
  assert.equal(purchaseOrderMatchesVendor({ vendorId: null, orderVendorId: 1, orderStatus: 'open' }), false);
  assert.equal(paymentFitsPurchaseOrder({ amountCents: 500, remainingCents: 500 }), true);
  assert.equal(paymentFitsPurchaseOrder({ amountCents: 501, remainingCents: 500 }), false);
  assert.equal(paymentFitsPurchaseOrder({ amountCents: 0, remainingCents: 500 }), false);
});

test('invoice parser accepts exact cents and rejects malformed/unsafe amount precision', () => {
  const invoice = (amount: string) => parseInvoice(`Vendor: Example\nInvoice no: EX-1001\nPurchase order: PO-1001\nAmount due: USD ${amount}\nPay to wallet: ${RECIPIENT}`);
  assert.equal(invoice('12.34').amountCents, 1234);
  assert.equal(invoice('12.345').amountCents, null);
  assert.equal(invoice('0').amountCents, null);
  assert.equal(invoice('90071992547409.92').amountCents, null);
});

test('payment amounts reject zero, negative, unsafe cents and invalid wei', () => {
  assert.doesNotThrow(() => validatePaymentAmount(100, 1n));
  assert.throws(() => validatePaymentAmount(0), /positive/);
  assert.throws(() => validatePaymentAmount(-10), /positive/);
  assert.throws(() => validatePaymentAmount(Number.MAX_SAFE_INTEGER + 1), /safely representable/);
  assert.throws(() => validatePaymentAmount(100, 0n), /uint256/);
  assert.throws(() => validatePaymentAmount(100, 1n << 256n), /uint256/);
});

test('recipient validation rejects malformed and zero addresses', () => {
  assert.equal(validateRecipientAddress(RECIPIENT), RECIPIENT);
  assert.throws(() => validateRecipientAddress('0x1234'), /valid Ethereum address/);
  assert.throws(() => validateRecipientAddress('0x0000000000000000000000000000000000000000'), /zero address/);
});

test('on-chain approval requires the exact pending Maker request', () => {
  const expected = { maker: MAKER, target: RECIPIENT, valueWei: '1000' };
  const exact = { status: 'PENDING', requester: MAKER, target: RECIPIENT, valueWei: '1000', isNativeTransfer: true };
  assert.deepEqual(paymentRequestMismatches(exact, expected), []);
  assert.match(paymentRequestMismatches({ ...exact, requester: CHECKER }, expected).join(' '), /requester/);
  assert.match(paymentRequestMismatches({ ...exact, target: OWNER }, expected).join(' '), /recipient/);
  assert.match(paymentRequestMismatches({ ...exact, valueWei: '1001' }, expected).join(' '), /amount/);
  assert.match(paymentRequestMismatches({ ...exact, status: 'COMPLETED' }, expected).join(' '), /PENDING/);
  assert.match(paymentRequestMismatches({ ...exact, isNativeTransfer: false }, expected).join(' '), /native transfer/);
});

test('duplicate invoice matching is case-insensitive and independent of insertion order', () => {
  assert.equal(hasDuplicateInvoiceNumber('LP-3301', ['tf-7710', 'lp-3301']), true);
  assert.equal(hasDuplicateInvoiceNumber('LP-3301', ['TF-7710', null]), false);
  assert.equal(hasDuplicateInvoiceNumber(null, ['LP-3301']), false);
});

test('browser mutations accept only local Four Eyes and Vite origins/hosts', () => {
  assert.equal(isAllowedLocalOrigin('http://localhost:4004', 4004), true);
  assert.equal(isAllowedLocalOrigin('http://127.0.0.1:5173', 4004), true);
  assert.equal(isAllowedLocalOrigin('https://localhost:4004', 4004), false);
  assert.equal(isAllowedLocalOrigin('https://attacker.example', 4004), false);
  assert.equal(isAllowedLocalHost('localhost:4004', 4004), true);
  assert.equal(isAllowedLocalHost('attacker.example:4004', 4004), false);
});
