import { getAddress, isAddress, type Address } from 'viem';

export interface AgentIdentityContext {
  maker: Address;
  checker: Address;
  owner?: Address | null;
  recovery?: Address | null;
  broadcasters?: readonly Address[];
}

export interface PaymentRequestSnapshot {
  status: string;
  requester: Address;
  target: Address;
  valueWei: string;
  isNativeTransfer: boolean;
}

export interface ExpectedPaymentRequest {
  maker: Address;
  target: Address;
  valueWei: string;
}

export interface PurchaseOrderValidationInput {
  vendorId: number | null;
  orderVendorId: number | null;
  orderStatus: string | null;
  amountCents: number | null;
  remainingCents: number | null;
}

export interface SubmissionDatabase {
  prepare(query: string): {
    run(...parameters: unknown[]): { changes: number };
  };
}

export interface ResetArtifactCounts {
  linkedRequests: number;
  signedApprovals: number;
  transactionEvidence: number;
}

export function assertIndependentAgentIdentities(context: AgentIdentityContext): void {
  const maker = getAddress(context.maker);
  const checker = getAddress(context.checker);
  if (maker.toLowerCase() === checker.toLowerCase()) {
    throw new Error('Maker and Checker must be different wallets.');
  }

  const privileged = [context.owner, context.recovery, ...(context.broadcasters ?? [])].filter(Boolean) as Address[];
  if (privileged.some((address) => address.toLowerCase() === maker.toLowerCase())) {
    throw new Error('Maker must not hold Owner, Recovery, or Broadcaster authority.');
  }
  if (privileged.some((address) => address.toLowerCase() === checker.toLowerCase())) {
    throw new Error('Checker must not hold Owner, Recovery, or Broadcaster authority.');
  }
}

export function validatePaymentAmount(amountCents: number | null, amountWei?: bigint): void {
  if (amountCents === null || !Number.isSafeInteger(amountCents) || amountCents <= 0) {
    throw new Error('Payment amount must be a positive, safely representable number of cents.');
  }
  if (amountWei !== undefined && (amountWei <= 0n || amountWei >= 1n << 256n)) {
    throw new Error('Payment amount is outside the supported positive uint256 range.');
  }
}

export function purchaseOrderMatchesVendor(input: Pick<PurchaseOrderValidationInput, 'vendorId' | 'orderVendorId' | 'orderStatus'>): boolean {
  return input.vendorId !== null && input.orderVendorId !== null && input.orderVendorId === input.vendorId && input.orderStatus === 'open';
}

export function paymentFitsPurchaseOrder(input: Pick<PurchaseOrderValidationInput, 'amountCents' | 'remainingCents'>): boolean {
  return input.amountCents !== null
    && Number.isSafeInteger(input.amountCents)
    && input.amountCents > 0
    && input.remainingCents !== null
    && Number.isSafeInteger(input.remainingCents)
    && input.remainingCents >= 0
    && input.amountCents <= input.remainingCents;
}

export function validateRecipientAddress(recipient: string | null | undefined): Address {
  if (!recipient || !isAddress(recipient, { strict: false })) {
    throw new Error('Payment recipient must be a valid Ethereum address.');
  }
  const normalized = getAddress(recipient);
  if (normalized === '0x0000000000000000000000000000000000000000') {
    throw new Error('Payment recipient cannot be the zero address.');
  }
  return normalized;
}

export function paymentRequestMismatches(
  actual: PaymentRequestSnapshot,
  expected: ExpectedPaymentRequest,
): string[] {
  const mismatches: string[] = [];
  if (actual.status !== 'PENDING') mismatches.push(`request is ${actual.status}, not PENDING`);
  if (!actual.isNativeTransfer) mismatches.push('request is not a native transfer');
  if (actual.requester.toLowerCase() !== expected.maker.toLowerCase()) mismatches.push('requester is not the configured Maker');
  if (actual.target.toLowerCase() !== expected.target.toLowerCase()) mismatches.push('on-chain recipient differs from the checked recipient');
  if (actual.valueWei !== expected.valueWei) mismatches.push('on-chain amount differs from the checked amount');
  return mismatches;
}

export function hasDuplicateInvoiceNumber(invoiceNo: string | null, otherInvoiceNumbers: readonly (string | null)[]): boolean {
  if (!invoiceNo) return false;
  const key = invoiceNo.trim().toLowerCase();
  return otherInvoiceNumbers.some((candidate) => candidate !== null && candidate.trim().toLowerCase() === key);
}

export function claimUniqueInvoiceSubmission(database: SubmissionDatabase, invoiceId: number, createdAt: string): boolean {
  const result = database.prepare(
    `INSERT OR IGNORE INTO payment_submissions (invoice_id, status, created_at, updated_at)
     VALUES (?, 'submitting', ?, ?)`,
  ).run(invoiceId, createdAt, createdAt);
  return result.changes === 1;
}

export function assertDatabaseResetSafe(counts: ResetArtifactCounts): void {
  if (counts.linkedRequests || counts.signedApprovals || counts.transactionEvidence) {
    throw new Error('Database reset refused: payment requests, signed approvals, or transaction evidence exist. Preserve the audit trail and clear only non-chain decisions.');
  }
}

export function isAllowedLocalOrigin(origin: string, port: number): boolean {
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:') return false;
  const localHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]';
  if (!localHost) return false;
  return parsed.port === String(port) || parsed.port === '5173';
}

export function isAllowedLocalHost(hostHeader: string | undefined, port: number): boolean {
  if (!hostHeader) return false;
  const normalized = hostHeader.toLowerCase();
  return [
    `localhost:${port}`,
    `127.0.0.1:${port}`,
    `[::1]:${port}`,
  ].includes(normalized);
}
