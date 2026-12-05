import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isAddress, isHex, type Address, type Hex } from 'viem';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..');
export const DATA_DIR = path.join(ROOT, 'data');
export const SIGNED_DIR = path.join(ROOT, 'signed');
export const DB_PATH = path.join(DATA_DIR, 'four-eyes.db');

function env(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v ? v : undefined;
}

function addressEnv(name: string): Address | undefined {
  const v = env(name);
  if (!v) return undefined;
  if (!isAddress(v)) throw new Error(`${name} is not a valid address`);
  return v as Address;
}

function keyEnv(name: string): Hex | undefined {
  const v = env(name);
  if (!v) return undefined;
  const withPrefix = v.startsWith('0x') ? v : `0x${v}`;
  if (!isHex(withPrefix) || withPrefix.length !== 66) {
    // Never echo the value back: it is a private key.
    throw new Error(`${name} must be a 32-byte hex private key`);
  }
  return withPrefix as Hex;
}

export const config = {
  port: Number(env('PORT') ?? 4004),
  rpcUrl: env('RPC_URL'),
  accountAddress: addressEnv('ACCOUNT_ADDRESS'),
  makerKey: keyEnv('MAKER_PRIVATE_KEY'),
  checkerKey: keyEnv('CHECKER_PRIVATE_KEY'),
  llm: {
    baseUrl: env('LLM_BASE_URL'),
    model: env('LLM_MODEL'),
    apiKey: env('LLM_API_KEY'),
  },
  weiPerUsd: BigInt(env('WEI_PER_USD') ?? '100000000000'),
  vendorAddressOverrides: (env('VENDOR_ADDRESSES') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  explorer: 'https://sepolia.etherscan.io',
};

/** True when the app can talk to the governed account. */
export function chainConfigured(): boolean {
  return Boolean(config.rpcUrl && config.accountAddress);
}

export function usdCentsToWei(cents: number): bigint {
  return (BigInt(cents) * config.weiPerUsd) / 100n;
}

export function txUrl(hash: string): string {
  return `${config.explorer}/tx/${hash}`;
}

export function addressUrl(address: string): string {
  return `${config.explorer}/address/${address}`;
}
