/**
 * Writes a signed approval as a `.bloxmeta.json` file, the format the
 * Bloxchain Platform imports under Approvals > Import signed file.
 *
 * Shape taken from the Platform documentation ("Signed files"): a `payload`
 * holding the signed meta-transaction with every number as a decimal string,
 * a `context` the importing device checks, and `presentation` display text.
 *
 * A signed file is a bearer instrument: whoever holds it and may submit can
 * execute it until it expires. It is written to ./signed, which is gitignored.
 */
import type { MetaTransaction } from '@bloxchain/sdk';
import fs from 'node:fs';
import path from 'node:path';
import { formatEther, type Address } from 'viem';
import { SIGNED_DIR } from './config.js';

export const FILE_FORMAT = 'bloxchain/portable-signed-meta-tx';

/** bigint and number become decimal strings; everything else is left as it is. */
export function stringifyNumbers(value: unknown): unknown {
  if (typeof value === 'bigint' || typeof value === 'number') return value.toString(10);
  if (Array.isArray(value)) return value.map(stringifyNumbers);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, stringifyNumbers(v)]));
  }
  return value;
}

export interface SignedFileInput {
  metaTx: MetaTransaction;
  chainId: number;
  account: Address;
  signer: Address;
  invoiceNo: string;
  vendorName: string;
}

export function buildSignedFile(input: SignedFileInput): Record<string, unknown> {
  const { metaTx } = input;
  const eth = formatEther(metaTx.txRecord.params.value);
  const to = metaTx.txRecord.params.target;
  return {
    format: FILE_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    presentation: {
      title: `Approve transfer of ${eth} ETH`,
      summary: `${eth} ETH to ${to.slice(0, 6)}...${to.slice(-4)} for invoice ${input.invoiceNo} (${input.vendorName})`,
      operationName: 'NATIVE_TRANSFER',
      workflowPath: 'Signed approval',
      signerRole: 'CHECKER',
    },
    context: {
      chainId: input.chainId,
      verifyingContract: input.account,
      signer: input.signer,
      txId: metaTx.txRecord.txId.toString(10),
      deadline: Number(metaTx.params.deadline),
    },
    payload: stringifyNumbers(metaTx),
  };
}

export function writeSignedFile(input: SignedFileInput): string {
  fs.mkdirSync(SIGNED_DIR, { recursive: true });
  const safe = input.invoiceNo.replace(/[^A-Za-z0-9_-]/g, '_');
  const name = `approve-${safe}-tx${input.metaTx.txRecord.txId}.bloxmeta.json`;
  const full = path.join(SIGNED_DIR, name);
  fs.writeFileSync(full, JSON.stringify(buildSignedFile(input), null, 2) + '\n', { mode: 0o600 });
  return name;
}

// ---------------------------------------------------------------- shape check

function shapeOf(value: unknown, prefix: string, out: Map<string, string>): void {
  if (Array.isArray(value)) {
    out.set(prefix, 'array');
    if (value.length) shapeOf(value[0], `${prefix}[]`, out);
  } else if (value && typeof value === 'object') {
    out.set(prefix, 'object');
    for (const [k, v] of Object.entries(value)) shapeOf(v, prefix ? `${prefix}.${k}` : k, out);
  } else {
    out.set(prefix, value === null ? 'null' : typeof value);
  }
}

/**
 * Compares the key structure of two signed files and lists the differences.
 * Use it to compare a file this app wrote with one exported from the
 * Platform ("Share to another device" > Download), which is the ground truth.
 * Only keys and value types are compared; values are never printed.
 */
export function compareShapes(reference: unknown, candidate: unknown): string[] {
  const a = new Map<string, string>();
  const b = new Map<string, string>();
  shapeOf(reference, '', a);
  shapeOf(candidate, '', b);
  const diffs: string[] = [];
  for (const [key, type] of a) {
    if (key.startsWith('presentation')) continue; // display text only
    if (!b.has(key)) diffs.push(`missing in ours:   ${key} (${type})`);
    else if (b.get(key) !== type) diffs.push(`type differs:      ${key} reference=${type} ours=${b.get(key)}`);
  }
  for (const [key, type] of b) {
    if (key.startsWith('presentation')) continue;
    if (!a.has(key)) diffs.push(`extra in ours:     ${key} (${type})`);
  }
  return diffs;
}
