/**
 * Everything that touches the Bloxchain governed account lives here.
 *
 * Path used: "Signed approval".
 *   1. Maker key posts a NATIVE_TRANSFER request on-chain  (executeWithTimeLock)
 *   2. Checker key signs an approval off-chain              (SIGN_META_APPROVE)
 *   3. A person imports the signed file in the Bloxchain Platform and executes
 *      it with the Broadcaster wallet                       (EXECUTE_META_APPROVE)
 *
 * This file never holds the Owner, Broadcaster or Recovery key.
 */
import {
  EngineBlox,
  GUARD_CONTROLLER_FUNCTION_SELECTORS,
  GuardController,
  MetaTransactionSigner,
  TxAction,
  metaTxDeadlineFor,
  txIdFromReceipt,
  txStatusName,
  type MetaTransaction,
  type TxRecord,
} from '@bloxchain/sdk';
import {
  createPublicClient,
  createWalletClient,
  http,
  type Address,
  type Hex,
  type PublicClient,
  type WalletClient,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';
import { chainConfigured, config } from './config.js';

export const CHAIN = sepolia;

/** Gas allowed for the inner ETH transfer when the request is executed. */
const INNER_GAS_LIMIT = 60_000n;
/** How long a signed approval stays valid. The Platform's own default is one hour. */
const APPROVAL_TTL_SECONDS = 3600n;
/** Fixed gas for the tests that are expected to be refused, so they still reach the chain. */
const FORCED_GAS = 400_000n;

export class ChainNotConfiguredError extends Error {
  constructor(missing: string) {
    super(`${missing} is not set in .env. The app is running in simulation.`);
  }
}

let cachedPublic: PublicClient | undefined;
let chainChecked = false;

function publicClient(): PublicClient {
  if (!config.rpcUrl) throw new ChainNotConfiguredError('RPC_URL');
  cachedPublic ??= createPublicClient({ chain: CHAIN, transport: http(config.rpcUrl) }) as PublicClient;
  return cachedPublic;
}

async function ensureSepolia(): Promise<void> {
  if (chainChecked) return;
  const id = await publicClient().getChainId();
  if (id !== CHAIN.id) {
    throw new Error(`RPC_URL points at chain ${id}; this app expects Sepolia (${CHAIN.id}).`);
  }
  chainChecked = true;
}

function account(): Address {
  if (!config.accountAddress) throw new ChainNotConfiguredError('ACCOUNT_ADDRESS');
  return config.accountAddress;
}

function walletFor(key: Hex | undefined, name: string): WalletClient {
  if (!key) throw new ChainNotConfiguredError(name);
  return createWalletClient({
    account: privateKeyToAccount(key),
    chain: CHAIN,
    transport: http(config.rpcUrl),
  });
}

export function makerAddress(): Address | undefined {
  return config.makerKey ? privateKeyToAccount(config.makerKey).address : undefined;
}

export function checkerAddress(): Address | undefined {
  return config.checkerKey ? privateKeyToAccount(config.checkerKey).address : undefined;
}

const CONFIGURED_OWNER = '0x25eFD085E3f1c293D3eAA994769795aaf53d614e' as Address;

/**
 * Permissioned account views require an address that holds read permission.
 * The Owner is used deliberately; Maker/Checker callers make RBAC views revert.
 */
function readGuard(readAs: Address = CONFIGURED_OWNER): GuardController {
  return new GuardController(publicClient(), undefined, account(), CHAIN, readAs);
}

function guardAs(key: Hex | undefined, name: string): GuardController {
  return new GuardController(publicClient(), walletFor(key, name), account(), CHAIN);
}

// ---------------------------------------------------------------- reads

export interface ChainState {
  chainId: number;
  account: Address;
  owner: Address | null;
  recovery: Address | null;
  broadcasters: Address[];
  timeLockSeconds: string | null;
  protocolVersion: string | null;
  accountBalanceWei: string;
  pendingTxIds: string[];
  maker: { address: Address; balanceWei: string; roles: string[] } | null;
  checker: { address: Address; balanceWei: string; roles: string[] } | null;
  warnings: string[];
}

async function soft<T>(warnings: string[], label: string, fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    warnings.push(`${label}: ${shortError(err)}`);
    return fallback;
  }
}

async function roleNames(guard: GuardController, wallet: Address, warnings: string[]): Promise<string[]> {
  const hashes = await soft(warnings, 'Could not read roles', () => guard.getWalletRoles(wallet), [] as Hex[]);
  const names: string[] = [];
  for (const hash of hashes) {
    const role = await soft(warnings, 'Could not read a role name', () => guard.getRole(hash), null);
    names.push(role?.roleName ?? hash);
  }
  return names;
}

export async function readChainState(): Promise<ChainState> {
  await ensureSepolia();
  const client = publicClient();
  const guard = readGuard();
  const warnings: string[] = [];

  const [owner, recovery, broadcasters, timeLock, version, balance, pending] = await Promise.all([
    soft(warnings, 'Could not read owner', () => guard.owner(), null),
    soft(warnings, 'Could not read recovery', () => guard.getRecovery(), null),
    soft(warnings, 'Could not read broadcasters', () => guard.getBroadcasters(), [] as Address[]),
    soft(warnings, 'Could not read time lock', () => guard.getTimeLockPeriodSec(), null),
    soft(warnings, 'Could not read protocol version', () => guard.protocolVersion(), null),
    client.getBalance({ address: account() }),
    soft(warnings, 'Could not read pending requests', () => guard.getPendingTransactions(), [] as bigint[]),
  ]);

  const agent = async (address: Address | undefined) =>
    address
      ? {
          address,
          balanceWei: (await client.getBalance({ address })).toString(),
          roles: await roleNames(guard, address, warnings),
        }
      : null;

  const maker = await agent(makerAddress());
  const checker = await agent(checkerAddress());

  if (maker && !maker.roles.length) { /* Role configuration is reported on the Treasury setup page. */ }
  if (checker && !checker.roles.length) { /* Role configuration is reported on the Treasury setup page. */ }
  if (maker && checker && maker.address === checker.address) {
    warnings.push('Maker and Checker are the same address. That defeats the separation of duties.');
  }
  for (const [name, a] of [['Maker', maker], ['Checker', checker]] as const) {
    if (!a) continue;
    if (owner && a.address === owner) warnings.push(`${name} is the Owner. Agents must not hold protected roles.`);
    if (broadcasters.includes(a.address)) warnings.push(`${name} is a Broadcaster. A person should broadcast, not an agent.`);
  }

  return {
    chainId: CHAIN.id,
    account: account(),
    owner,
    recovery,
    broadcasters,
    timeLockSeconds: timeLock === null ? null : timeLock.toString(),
    protocolVersion: version,
    accountBalanceWei: balance.toString(),
    pendingTxIds: pending.map(String),
    maker,
    checker,
    warnings,
  };
}

export interface RequestView {
  txId: string;
  status: string;
  requester: Address;
  target: Address;
  valueWei: string;
  executionSelector: Hex;
  releaseTime: number;
  isNativeTransfer: boolean;
}

function viewOf(record: TxRecord): RequestView {
  return {
    txId: record.txId.toString(),
    status: txStatusName(record.status),
    requester: record.params.requester,
    target: record.params.target,
    valueWei: record.params.value.toString(),
    executionSelector: record.params.executionSelector,
    releaseTime: Number(record.releaseTime),
    isNativeTransfer:
      record.params.executionSelector.toLowerCase() === EngineBlox.NATIVE_TRANSFER_SELECTOR.toLowerCase(),
  };
}

export async function readRequest(txId: bigint): Promise<RequestView> {
  await ensureSepolia();
  return viewOf(await readGuard().getTransaction(txId));
}

// ---------------------------------------------------------------- maker

export interface PostedRequest {
  hash: Hex;
  txId: string;
}

/** The Maker key asks the account to pay `payee`. Nothing moves until it is approved and executed. */
export async function postPaymentRequest(payee: Address, valueWei: bigint): Promise<PostedRequest> {
  await ensureSepolia();
  const maker = makerAddress();
  if (!maker) throw new ChainNotConfiguredError('MAKER_PRIVATE_KEY');
  const guard = guardAs(config.makerKey, 'MAKER_PRIVATE_KEY');

  const result = await guard.executeWithTimeLock(
    payee,
    valueWei,
    EngineBlox.NATIVE_TRANSFER_SELECTOR,
    '0x',
    INNER_GAS_LIMIT,
    EngineBlox.NATIVE_TRANSFER_OPERATION,
    { from: maker },
  );
  const receipt = await result.wait();
  if (receipt.status !== 'success') {
    throw new Error(`The request transaction reverted (${result.hash}).`);
  }

  let txId = txIdFromReceipt(receipt, { address: account() });
  if (txId === undefined) txId = await findPendingRequest(maker, payee, valueWei);
  if (txId === undefined) {
    throw new Error(`Request mined (${result.hash}) but its id could not be read from the account.`);
  }
  return { hash: result.hash, txId: txId.toString() };
}

async function findPendingRequest(requester: Address, target: Address, valueWei: bigint): Promise<bigint | undefined> {
  const guard = readGuard();
  const ids = await guard.getPendingTransactions();
  for (const id of [...ids].sort((a, b) => (a > b ? -1 : 1))) {
    const r = await guard.getTransaction(id);
    if (
      r.params.requester.toLowerCase() === requester.toLowerCase() &&
      r.params.target.toLowerCase() === target.toLowerCase() &&
      r.params.value === valueWei
    ) {
      return id;
    }
  }
  return undefined;
}

// ---------------------------------------------------------------- checker

export interface SignedApproval {
  metaTx: MetaTransaction;
  signer: Address;
  deadline: number;
}

/**
 * The Checker key signs an approval for an existing request. Nothing is sent
 * on-chain here: the signature is handed to a person as a file.
 */
export async function signApproval(txId: bigint): Promise<SignedApproval> {
  await ensureSepolia();
  const checker = checkerAddress();
  if (!checker || !config.checkerKey) throw new ChainNotConfiguredError('CHECKER_PRIVATE_KEY');

  const client = publicClient();
  const guard = readGuard();
  const ttl = await metaTxDeadlineFor(client, APPROVAL_TTL_SECONDS);
  const params = await guard.createMetaTxParams(
    account(),
    GUARD_CONTROLLER_FUNCTION_SELECTORS.APPROVE_TIMELOCK_EXECUTION_META_SELECTOR,
    TxAction.SIGN_META_APPROVE,
    ttl,
    0n, // no gas-price ceiling
    checker,
  );

  const signer = new MetaTransactionSigner(client, undefined, account(), CHAIN);
  const metaTx = await signer.createSignedMetaTransactionForExisting(txId, params, checker, config.checkerKey);
  return { metaTx, signer: checker, deadline: Number(metaTx.params.deadline) };
}

// ---------------------------------------------------------------- tests that must be refused

export interface RefusalTest {
  hash: Hex | null;
  refused: boolean;
  detail: string;
}

async function expectRefusal(send: () => Promise<{ hash: Hex }>): Promise<RefusalTest> {
  let hash: Hex;
  try {
    hash = (await send()).hash;
  } catch (err) {
    // The node refused to accept the transaction at all, so there is nothing to link to.
    return { hash: null, refused: true, detail: `Not accepted by the node: ${shortError(err)}` };
  }
  const receipt = await publicClient().waitForTransactionReceipt({ hash });
  return receipt.status === 'reverted'
    ? { hash, refused: true, detail: 'The account reverted the transaction.' }
    : { hash, refused: false, detail: 'The transaction SUCCEEDED. Check the role permissions.' };
}

const forced = (from: Address) => ({ from, gas: FORCED_GAS, simulationMode: 'skip' as const });

/** The Maker tries to approve a request. It holds only the Request step, so the account must refuse. */
export async function makerTriesToApprove(txId: bigint): Promise<RefusalTest> {
  await ensureSepolia();
  const maker = makerAddress();
  if (!maker) throw new ChainNotConfiguredError('MAKER_PRIVATE_KEY');
  const guard = guardAs(config.makerKey, 'MAKER_PRIVATE_KEY');
  return expectRefusal(() => guard.approveTimeLockExecution(txId, forced(maker)));
}

/** The Checker approves on the delayed path before the time lock has run out. The account must refuse. */
export async function checkerApprovesEarly(txId: bigint): Promise<RefusalTest> {
  await ensureSepolia();
  const checker = checkerAddress();
  if (!checker) throw new ChainNotConfiguredError('CHECKER_PRIVATE_KEY');
  const request = await readRequest(txId);
  if (request.status !== 'PENDING') {
    throw new Error(`Request ${txId} is ${request.status}, not PENDING.`);
  }
  const block = await publicClient().getBlock();
  if (Number(block.timestamp) >= request.releaseTime - 120) {
    // Past (or within two minutes of) the release time this would really pay out.
    throw new Error(`Request ${txId} is no longer inside its time lock. Use a newer request.`);
  }
  const guard = guardAs(config.checkerKey, 'CHECKER_PRIVATE_KEY');
  return expectRefusal(() => guard.approveTimeLockExecution(txId, forced(checker)));
}

/** The Checker tries to create a payment request. It holds only approval steps, so the account must refuse. */
export async function checkerTriesToRequest(): Promise<RefusalTest> {
  await ensureSepolia();
  const checker = checkerAddress();
  if (!checker) throw new ChainNotConfiguredError('CHECKER_PRIVATE_KEY');
  const guard = guardAs(config.checkerKey, 'CHECKER_PRIVATE_KEY');
  return expectRefusal(() =>
    guard.executeWithTimeLock(
      checker,
      1n,
      EngineBlox.NATIVE_TRANSFER_SELECTOR,
      '0x',
      INNER_GAS_LIMIT,
      EngineBlox.NATIVE_TRANSFER_OPERATION,
      forced(checker),
    ),
  );
}

// ---------------------------------------------------------------- helpers

export function shortError(err: unknown): string {
  const e = err as { shortMessage?: string; message?: string };
  return (e?.shortMessage ?? e?.message ?? String(err)).split('\n')[0].slice(0, 240);
}

export { chainConfigured };
