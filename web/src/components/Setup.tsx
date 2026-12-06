import {
  BasicFactory,
  GuardController,
  RuntimeRBAC,
  MetaTransactionSigner,
  TxAction,
  EngineBlox,
  RoleConfigActionType,
  RUNTIME_RBAC_FUNCTION_SELECTORS,
  RUNTIME_RBAC_OPERATION_TYPES,
  GUARD_CONTROLLER_FUNCTION_SELECTORS,
  basicFactorySendGasLimit,
  getOfficialBasicMint,
  resolveOfficialNetwork,
  roleConfigBatchExecutionParams,
  encodeCreateRole,
  encodeAddWallet,
  encodeAddFunctionToRole,
  metaTxDeadlineFor,
  txIdFromReceipt,
  txStatusName,
  TxStatus,
  type MetaTransaction,
  type RoleConfigAction,
  type OfficialAddressesFile,
} from '@bloxchain/sdk';
import { ABIS, ALL_ERROR_ABI } from '@bloxchain/sdk/abi';
import {
  createPublicClient,
  createWalletClient,
  custom,
  formatEther,
  formatGwei,
  getAddress,
  isAddress,
  keccak256,
  parseEther,
  toBytes,
  type Address,
  type Hex,
  type PublicClient,
  type WalletClient,
} from 'viem';
import { sepolia } from 'viem/chains';
import { useEffect, useMemo, useState } from 'react';
import catalog from '@bloxchain/contracts/official-deployed-addresses.json';

type InjectedProvider = {
  request(args: { method: string; params?: unknown[] | object }): Promise<unknown>;
  on?(event: string, listener: (...args: unknown[]) => void): void;
  removeListener?(event: string, listener: (...args: unknown[]) => void): void;
};

declare global {
  interface Window {
    ethereum?: InjectedProvider;
  }
}

type Notice = { tone: 'info' | 'good' | 'bad'; text: string };
type RoleSummary = { hash: Hex; name: string; capacity: string; walletCount: string; protectedRole: boolean };
type PreparedGovernance = {
  label: string;
  metaTx: Awaited<ReturnType<MetaTransactionSigner['createUnsignedMetaTransactionForNew']>>;
  innerGas: bigint;
};

const INITIAL_ACCOUNT = '0x54935230541B2f5b026024c5c6A272C733Ed59aF' as Address;
const DEPLOYED_V2 = '0x4F978c9265f9399732cECd7Bdf9b3BEf40b99621' as Address;
const OWNER = '0x25eFD085E3f1c293D3eAA994769795aaf53d614e' as Address;
const MAKER = '0x7A82565951DC384e2b2274D540d8B717a142e804' as Address;
const CHECKER = '0x9ff5996EDa68835A21a00c6c293ebAe4564dCC09' as Address;
const BROADCASTER = '0x8E25Cf33D58d091F9e8ba2AaD5c512a51B6B9Ee6' as Address;
const RECOVERY = '0xa0A23b78A1C91022a93aD72426b80521Ee14a12B' as Address;
const ROLE_CONFIG_INNER_GAS = 2_500_000n;
const officialCatalog = catalog as unknown as OfficialAddressesFile;

function providerOf(): InjectedProvider {
  if (!window.ethereum) throw new Error('MetaMask was not detected. Open this page in a browser with the MetaMask extension enabled.');
  return window.ethereum;
}

function makeClients(account?: Address): { publicClient: PublicClient; walletClient: WalletClient } {
  const transport = custom(providerOf() as Parameters<typeof custom>[0]);
  const publicClient = createPublicClient({ chain: sepolia, transport }) as PublicClient;
  const walletClient = createWalletClient({ ...(account ? { account } : {}), chain: sepolia, transport }) as WalletClient;
  return { publicClient, walletClient };
}

function messageOf(error: unknown): string {
  const value = error as { shortMessage?: string; message?: string };
  return value?.shortMessage ?? value?.message ?? String(error);
}

function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

interface SetupProps {
  embedded?: boolean;
  onClose?: () => void;
}

export default function Setup({ embedded = false, onClose }: SetupProps) {
  const [accountAddress, setAccountAddress] = useState<Address>(DEPLOYED_V2);
  const [connectedAddress, setConnectedAddress] = useState<Address | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice>({ tone: 'info', text: 'Connect the existing Owner wallet in MetaMask to begin. This page never requests or stores a private key.' });
  const [busy, setBusy] = useState(false);
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [makerRoleWallets, setMakerRoleWallets] = useState<Address[]>([]);
  const [checkerRoleWallets, setCheckerRoleWallets] = useState<Address[]>([]);
  const [makerRequestGrant, setMakerRequestGrant] = useState(false);
  const [checkerApprovalGrant, setCheckerApprovalGrant] = useState(false);
  const [broadcasterApprovalGrant, setBroadcasterApprovalGrant] = useState(false);
  const [inspection, setInspection] = useState<{ owner: string; broadcasters: string[]; recovery: string; timelock: string; protocol: string } | null>(null);
  const [preflight, setPreflight] = useState<{ factory: Address; implementation: Address; sendGas: bigint; estimatedGas: bigint | null; maxFee: bigint; ownerBalance: bigint; simulatedAddress: Address } | null>(null);
  const [innerGasText, setInnerGasText] = useState(ROLE_CONFIG_INNER_GAS.toString());
  const [prepared, setPrepared] = useState<PreparedGovernance | null>(null);
  const [outerGas, setOuterGas] = useState<bigint | null>(null);
  const [lastGovernanceHash, setLastGovernanceHash] = useState<Hex | null>(null);
  const [deployment, setDeployment] = useState<{ address: Address; hash: Hex } | null>(null);

  const rolesByName = useMemo(() => new Map(roles.map((role) => [role.name, role])), [roles]);
  const accountValid = isAddress(accountAddress);
  const onSepolia = chainId === sepolia.id;

  useEffect(() => {
    const provider = window.ethereum;
    if (!provider?.on) return;
    const accountListener = (accounts: unknown) => {
      const first = Array.isArray(accounts) ? accounts[0] : undefined;
      setConnectedAddress(typeof first === 'string' && isAddress(first) ? getAddress(first) : null);
    };
    const chainListener = (chain: unknown) => {
      const parsed = typeof chain === 'string' ? Number.parseInt(chain, 16) : Number(chain);
      setChainId(Number.isFinite(parsed) ? parsed : null);
      setPreflight(null);
      setPrepared(null);
    };
    provider.on('accountsChanged', accountListener);
    provider.on('chainChanged', chainListener);
    void provider.request({ method: 'eth_accounts' }).then(accountListener).catch(() => undefined);
    void provider.request({ method: 'eth_chainId' }).then(chainListener).catch(() => undefined);
    return () => {
      provider.removeListener?.('accountsChanged', accountListener);
      provider.removeListener?.('chainChanged', chainListener);
    };
  }, []);

  async function connectWallet(): Promise<Address> {
    const { walletClient } = makeClients();
    const addresses = await walletClient.requestAddresses();
    if (!addresses.length) throw new Error('MetaMask returned no connected accounts.');
    const [activeChain, activeAddress] = await Promise.all([walletClient.getChainId(), walletClient.getAddresses()]);
    setChainId(activeChain);
    const normalized = getAddress(activeAddress[0] ?? addresses[0]);
    setConnectedAddress(normalized);
    return normalized;
  }

  async function connect() {
    setBusy(true);
    try {
      const address = await connectWallet();
      setNotice({ tone: 'good', text: `Connected ${shortAddress(address)} on chain ${chainId ?? sepolia.id}. Verify the active MetaMask account is the intended role wallet before signing.` });
    } catch (error) {
      setNotice({ tone: 'bad', text: messageOf(error) });
    } finally {
      setBusy(false);
    }
  }

  async function switchToSepolia() {
    setBusy(true);
    try {
      const { walletClient } = makeClients(connectedAddress ?? undefined);
      await walletClient.switchChain({ id: sepolia.id });
      setChainId(await walletClient.getChainId());
      setPreflight(null);
      setPrepared(null);
      setNotice({ tone: 'good', text: 'MetaMask is now set to Ethereum Sepolia.' });
    } catch (error) {
      setNotice({ tone: 'bad', text: messageOf(error) });
    } finally {
      setBusy(false);
    }
  }

  function assertSepolia(): void {
    if (!accountValid) throw new Error('Enter a valid Treasury address.');
    if (!window.ethereum) throw new Error('MetaMask is unavailable in this browser.');
    if (chainId !== sepolia.id) throw new Error(`Switch MetaMask to Sepolia (chain ${sepolia.id}) first.`);
  }

  async function inspectAccount(targetAddress: Address = accountAddress) {
    setBusy(true);
    setNotice({ tone: 'info', text: 'Reading Treasury state from Sepolia…' });
    try {
      assertSepolia();
      const { publicClient } = makeClients(connectedAddress ?? undefined);
      const reader = new GuardController(publicClient, undefined, getAddress(targetAddress), sepolia, OWNER);
      const [owner, broadcasters, recovery, timelock, protocol, hashes] = await Promise.all([
        reader.owner(), reader.getBroadcasters(), reader.getRecovery(), reader.getTimeLockPeriodSec(), reader.protocolVersion(), reader.getSupportedRoles(),
      ]);
      const roleRows: RoleSummary[] = [];
      for (const hash of hashes) {
        const role = await reader.getRole(hash);
        roleRows.push({
          hash,
          name: role?.roleName ?? 'Unknown role',
          capacity: role?.maxWallets !== undefined && role?.maxWallets !== null ? role.maxWallets.toString() : 'unknown',
          walletCount: role?.walletCount !== undefined && role?.walletCount !== null ? role.walletCount.toString() : 'unknown',
          protectedRole: Boolean(role?.isProtected),
        });
      }
      setRoles(roleRows);
      const makerHash = keccak256(toBytes('MAKER'));
      const checkerHash = keccak256(toBytes('CHECKER'));
      const [makerWallets, checkerWallets] = await Promise.all([
        roleRows.some((role) => role.hash.toLowerCase() === makerHash.toLowerCase()) ? reader.getAuthorizedWallets(makerHash) : Promise.resolve([] as Address[]),
        roleRows.some((role) => role.hash.toLowerCase() === checkerHash.toLowerCase()) ? reader.getAuthorizedWallets(checkerHash) : Promise.resolve([] as Address[]),
      ]);
      setMakerRoleWallets(makerWallets);
      setCheckerRoleWallets(checkerWallets);
      const makerPermissions = makerWallets.length || roleRows.some((role) => role.hash.toLowerCase() === makerHash.toLowerCase())
        ? await reader.getActiveRolePermissions(makerHash)
        : [];
      const checkerPermissions = checkerWallets.length || roleRows.some((role) => role.hash.toLowerCase() === checkerHash.toLowerCase())
        ? await reader.getActiveRolePermissions(checkerHash)
        : [];
      const broadcasterPermissions = await reader.getActiveRolePermissions(EngineBlox.BROADCASTER_ROLE);
      const makerRequest = makerPermissions.find((permission) => permission.functionSelector.toLowerCase() === GUARD_CONTROLLER_FUNCTION_SELECTORS.EXECUTE_WITH_TIMELOCK_SELECTOR.toLowerCase());
      const checkerApproval = checkerPermissions.find((permission) => permission.functionSelector.toLowerCase() === GUARD_CONTROLLER_FUNCTION_SELECTORS.APPROVE_TIMELOCK_EXECUTION_META_SELECTOR.toLowerCase());
      setMakerRequestGrant(Boolean(makerRequest && EngineBlox.hasActionInBitmap(makerRequest.grantedActionsBitmap, TxAction.EXECUTE_TIME_DELAY_REQUEST)));
      setCheckerApprovalGrant(Boolean(checkerApproval && EngineBlox.hasActionInBitmap(checkerApproval.grantedActionsBitmap, TxAction.SIGN_META_APPROVE)));
      const broadcasterApproval = broadcasterPermissions.find((permission) => permission.functionSelector.toLowerCase() === GUARD_CONTROLLER_FUNCTION_SELECTORS.APPROVE_TIMELOCK_EXECUTION_META_SELECTOR.toLowerCase());
      setBroadcasterApprovalGrant(Boolean(broadcasterApproval && EngineBlox.hasActionInBitmap(broadcasterApproval.grantedActionsBitmap, TxAction.EXECUTE_META_APPROVE)));
      setInspection({
        owner,
        broadcasters,
        recovery,
        timelock: timelock !== undefined && timelock !== null ? timelock.toString() : 'unknown',
        protocol: protocol ?? 'unknown',
      });
      setNotice({ tone: 'good', text: `Read ${roleRows.length} supported roles from ${shortAddress(targetAddress)} using the Owner address as the eth_call sender.` });
    } catch (error) {
      setNotice({ tone: 'bad', text: messageOf(error) });
    } finally {
      setBusy(false);
    }
  }

  async function runDeploymentPreflight() {
    setBusy(true);
    setPreflight(null);
    setNotice({ tone: 'info', text: 'Checking official Sepolia Factory, implementation, current fees, gas envelope, and exact clone initialization simulation…' });
    try {
      assertSepolia();
      if (connectedAddress?.toLowerCase() !== OWNER.toLowerCase()) throw new Error('Connect the existing Owner wallet before deployment preflight.');
      const { publicClient } = makeClients(OWNER);
      const officialNetwork = resolveOfficialNetwork(officialCatalog, sepolia.id);
      const officialMint = getOfficialBasicMint(officialNetwork);
      const sendGas = basicFactorySendGasLimit(officialNetwork);
      const factoryClient = new BasicFactory(publicClient, undefined, officialMint.factory, sepolia, sendGas);
      const [actualChain, factoryCode, implementation, implementationCode, latestBlock, fees, ownerBalance] = await Promise.all([
        publicClient.getChainId(),
        publicClient.getCode({ address: officialMint.factory }),
        factoryClient.implementation(),
        publicClient.getCode({ address: officialMint.implementation }),
        publicClient.getBlock(),
        publicClient.estimateFeesPerGas(),
        publicClient.getBalance({ address: OWNER }),
      ]);
      if (actualChain !== sepolia.id) throw new Error(`Provider reports chain ${actualChain}, expected Sepolia.`);
      if (!factoryCode || factoryCode === '0x') throw new Error('Official BasicFactory has no code on Sepolia.');
      if (!implementationCode || implementationCode === '0x') throw new Error('Catalog BasicAccount implementation has no code on Sepolia.');
      if (implementation.toLowerCase() !== officialMint.implementation.toLowerCase()) throw new Error('Factory pinned implementation does not match the official catalog.');
      if (sendGas > latestBlock.gasLimit) throw new Error(`SDK send gas ${sendGas} exceeds latest block gas limit ${latestBlock.gasLimit}.`);
      const params = { initialOwner: OWNER, broadcaster: BROADCASTER, recovery: RECOVERY, timeLockPeriodSec: 86400n };
      const feesWei = fees.maxFeePerGas ?? fees.gasPrice ?? 0n;
      if (!feesWei) throw new Error('RPC did not return a usable gas price.');
      const maxCost = sendGas * feesWei;
      if (ownerBalance < maxCost) throw new Error(`Owner balance ${formatEther(ownerBalance)} ETH is below the SDK send-limit cost estimate ${formatEther(maxCost)} ETH.`);
      let estimatedGas: bigint | null = null;
      try {
        estimatedGas = await publicClient.estimateContractGas({ address: officialMint.factory, abi: ABIS.BasicFactory, functionName: 'cloneBlox', args: [OWNER, BROADCASTER, RECOVERY, 86400n], account: OWNER });
      } catch {
        // A node gas estimate can fail independently of a successful explicit-gas simulation.
      }
      const simulation = await publicClient.simulateContract({ address: officialMint.factory, abi: ABIS.BasicFactory, functionName: 'cloneBlox', args: [OWNER, BROADCASTER, RECOVERY, 86400n], account: OWNER, gas: sendGas });
      if (!simulation.result || !isAddress(simulation.result)) throw new Error('Factory simulation returned no clone address.');
      setPreflight({ factory: officialMint.factory, implementation, sendGas, estimatedGas, maxFee: feesWei, ownerBalance, simulatedAddress: getAddress(simulation.result) });
      setNotice({ tone: 'good', text: `Strict clone simulation succeeded. ${estimatedGas ? `Estimated execution ${estimatedGas.toLocaleString()} gas.` : 'Node estimate unavailable; using the official Sepolia SDK gas envelope.'} No transaction has been sent.` });
    } catch (error) {
      setNotice({ tone: 'bad', text: `Preflight blocked: ${messageOf(error)} No transaction was sent.` });
    } finally {
      setBusy(false);
    }
  }

  async function deployTreasury() {
    if (!preflight) return;
    setBusy(true);
    setNotice({ tone: 'info', text: 'The SDK is repeating strict simulation. MetaMask will ask you to approve the Treasury deployment.' });
    try {
      assertSepolia();
      const active = await connectWallet();
      if (active.toLowerCase() !== OWNER.toLowerCase()) throw new Error('MetaMask active account changed. Select the existing Owner account and try again.');
      const { publicClient, walletClient } = makeClients(OWNER);
      const officialNetwork = resolveOfficialNetwork(officialCatalog, sepolia.id);
      const { factory: factoryAddress } = getOfficialBasicMint(officialNetwork);
      const factory = new BasicFactory(publicClient, walletClient, factoryAddress, sepolia, preflight.sendGas);
      const result = await factory.cloneBlox({ initialOwner: OWNER, broadcaster: BROADCASTER, recovery: RECOVERY, timeLockPeriodSec: 86400n }, { from: OWNER, gas: preflight.sendGas });
      setNotice({ tone: 'info', text: `Deployment submitted (${result.hash}). Waiting for the receipt; do not resubmit.` });
      const receipt = await result.wait();
      if (receipt.status !== 'success') throw new Error(`Deployment receipt reverted: ${result.hash}`);
      const address = factory.cloneAddressFromReceipt(receipt as unknown as { logs: readonly { address: string; topics: readonly string[] }[] });
      if (!address) throw new Error(`Receipt succeeded but has no BloxCloned event. Preserve transaction ${result.hash} and stop; do not retry.`);
      const code = await publicClient.getCode({ address });
      if (!code || code === '0x') throw new Error(`Receipt succeeded but clone has no code at ${address}.`);
      const reader = new GuardController(publicClient, undefined, address, sepolia, OWNER);
      const [owner, broadcasters, recovery, timelock, protocol] = await Promise.all([reader.owner(), reader.getBroadcasters(), reader.getRecovery(), reader.getTimeLockPeriodSec(), reader.protocolVersion()]);
      if (owner.toLowerCase() !== OWNER.toLowerCase() || recovery.toLowerCase() !== RECOVERY.toLowerCase() || !broadcasters.some((candidate) => candidate.toLowerCase() === BROADCASTER.toLowerCase()) || timelock !== 86400n) {
        throw new Error(`Deployment ${address} exists, but one or more requested settings failed verification. Tx: ${result.hash}`);
      }
      setAccountAddress(address);
      setNotice({ tone: 'good', text: `Treasury deployed and verified. Owner, Broadcaster, Recovery, one-day timelock, and protocol ${protocol} match.` });
      await inspectAccount(address);
    } catch (error) {
      setNotice({ tone: 'bad', text: messageOf(error) });
    } finally {
      setBusy(false);
    }
  }

  function roleAction(kind: 'create-maker' | 'add-maker' | 'create-checker' | 'add-checker' | 'grant-maker-request' | 'grant-checker-approval', publicClient: PublicClient): { label: string; actions: RoleConfigAction[] } {
    if (kind === 'create-maker') return { label: 'Create MAKER role', actions: [{ actionType: RoleConfigActionType.CREATE_ROLE, data: encodeCreateRole(publicClient, accountAddress, 'MAKER', 1n) }] };
    if (kind === 'add-maker') return { label: 'Assign Maker wallet', actions: [{ actionType: RoleConfigActionType.ADD_WALLET, data: encodeAddWallet(publicClient, accountAddress, keccak256(toBytes('MAKER')), MAKER) }] };
    if (kind === 'create-checker') return { label: 'Create CHECKER role', actions: [{ actionType: RoleConfigActionType.CREATE_ROLE, data: encodeCreateRole(publicClient, accountAddress, 'CHECKER', 1n) }] };
    if (kind === 'add-checker') return { label: 'Assign Checker wallet', actions: [{ actionType: RoleConfigActionType.ADD_WALLET, data: encodeAddWallet(publicClient, accountAddress, keccak256(toBytes('CHECKER')), CHECKER) }] };
    if (kind === 'grant-maker-request') return { label: 'Grant Maker request permission', actions: [{ actionType: RoleConfigActionType.ADD_FUNCTION_TO_ROLE, data: encodeAddFunctionToRole(publicClient, accountAddress, keccak256(toBytes('MAKER')), { functionSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.EXECUTE_WITH_TIMELOCK_SELECTOR, grantedActionsBitmap: EngineBlox.createBitmapFromActions([TxAction.EXECUTE_TIME_DELAY_REQUEST]) }) }] };
    return { label: 'Grant Checker signed-approval permission', actions: [{ actionType: RoleConfigActionType.ADD_FUNCTION_TO_ROLE, data: encodeAddFunctionToRole(publicClient, accountAddress, keccak256(toBytes('CHECKER')), { functionSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.APPROVE_TIMELOCK_EXECUTION_META_SELECTOR, grantedActionsBitmap: EngineBlox.createBitmapFromActions([TxAction.SIGN_META_APPROVE]) }) }] };
  }

  async function signRoleChange(kind: 'create-maker' | 'add-maker' | 'create-checker' | 'add-checker' | 'grant-maker-request' | 'grant-checker-approval') {
    setBusy(true);
    setPrepared(null);
    setOuterGas(null);
    try {
      assertSepolia();
      if (!deployment && accountAddress.toLowerCase() === INITIAL_ACCOUNT.toLowerCase()) throw new Error('The previous Treasury is preserved and locked out from configuration by this utility. Deploy and verify Treasury V2 first.');
      const active = await connectWallet();
      if (active.toLowerCase() !== OWNER.toLowerCase()) throw new Error('Select the existing Owner account in MetaMask before signing this role operation.');
      const innerGas = BigInt(innerGasText);
      if (innerGas <= 0n) throw new Error('Inner execution gas must be greater than zero.');
      const { publicClient, walletClient } = makeClients(OWNER);
      const rbac = new RuntimeRBAC(publicClient, undefined, getAddress(accountAddress), sepolia, OWNER);
      const operation = roleAction(kind, publicClient);
      const executionParams = roleConfigBatchExecutionParams(publicClient, getAddress(accountAddress), operation.actions);
      const actions = operation.actions.map((action) => ({ actionType: Number(action.actionType), data: action.data }));
      const innerEstimate = await publicClient.estimateContractGas({ address: getAddress(accountAddress), abi: ABIS.RuntimeRBAC, functionName: 'executeRoleConfigBatch', args: [actions], account: getAddress(accountAddress) });
      const minimumInnerGas = innerEstimate + innerEstimate / 5n;
      if (innerGas < minimumInnerGas) throw new Error(`Inner gas ${innerGas.toLocaleString()} is below the measured estimate plus 20% margin (${minimumInnerGas.toLocaleString()}). Increase TxParams.gasLimit and simulate again.`);
      const latestBlock = await publicClient.getBlock();
      if (innerGas > latestBlock.gasLimit) throw new Error(`Inner gas ${innerGas.toLocaleString()} exceeds the latest block gas limit ${latestBlock.gasLimit.toLocaleString()}.`);
      await publicClient.simulateContract({ address: getAddress(accountAddress), abi: ABIS.RuntimeRBAC, functionName: 'executeRoleConfigBatch', args: [actions], account: getAddress(accountAddress), gas: innerGas });
      const deadline = await metaTxDeadlineFor(publicClient, 1800n);
      const metaParams = await rbac.createMetaTxParams(getAddress(accountAddress), RUNTIME_RBAC_FUNCTION_SELECTORS.ROLE_CONFIG_BATCH_META_SELECTOR, TxAction.SIGN_META_REQUEST_AND_APPROVE, deadline, 0n, OWNER);
      const unsignedMetaTx = await rbac.generateUnsignedMetaTransactionForNew(OWNER, getAddress(accountAddress), 0n, innerGas, RUNTIME_RBAC_OPERATION_TYPES.ROLE_CONFIG_BATCH, RUNTIME_RBAC_FUNCTION_SELECTORS.ROLE_CONFIG_BATCH_EXECUTE_SELECTOR, executionParams, metaParams);
      setNotice({ tone: 'info', text: `Inner action simulation passed. MetaMask will ask the Owner to sign ${operation.label}; this is a signature, not a transaction.` });
      const signer = new MetaTransactionSigner(publicClient, walletClient, getAddress(accountAddress), sepolia);
      const signedMetaTx = await signer.signMetaTransactionWithWallet(unsignedMetaTx);
      setPrepared({ label: operation.label, metaTx: signedMetaTx, innerGas });
      setNotice({ tone: 'good', text: `Owner signature prepared for ${operation.label}. Switch MetaMask to the existing Broadcaster wallet, then simulate the complete governance submission.` });
    } catch (error) {
      setNotice({ tone: 'bad', text: `${messageOf(error)} No transaction was submitted.` });
    } finally {
      setBusy(false);
    }
  }

  async function simulateRoleSubmission() {
    if (!prepared) return;
    setBusy(true);
    setOuterGas(null);
    try {
      assertSepolia();
      const { publicClient } = makeClients(connectedAddress ?? undefined);
      const account = getAddress(accountAddress);
      const estimated = await publicClient.estimateContractGas({ address: account, abi: ABIS.RuntimeRBAC, functionName: 'roleConfigBatchRequestAndApprove', args: [prepared.metaTx], account: BROADCASTER });
      const block = await publicClient.getBlock();
      const chosenGas = estimated + estimated / 5n;
      if (chosenGas > block.gasLimit) throw new Error(`Outer gas ${chosenGas} exceeds the current block gas limit ${block.gasLimit}.`);
      const [fees, broadcasterBalance] = await Promise.all([publicClient.estimateFeesPerGas(), publicClient.getBalance({ address: BROADCASTER })]);
      const maxFee = fees.maxFeePerGas ?? fees.gasPrice ?? 0n;
      if (maxFee <= 0n || broadcasterBalance < chosenGas * maxFee) throw new Error('Broadcaster balance is below the estimated role transaction gas cost.');
      await publicClient.simulateContract({ address: account, abi: ABIS.RuntimeRBAC, functionName: 'roleConfigBatchRequestAndApprove', args: [prepared.metaTx], account: BROADCASTER, gas: chosenGas });
      setOuterGas(chosenGas);
      setNotice({ tone: 'good', text: `Complete SDK governance call simulated from Broadcaster. Inner execution gas is ${prepared.innerGas.toLocaleString()}; outer transaction gas is ${chosenGas.toLocaleString()}. No transaction was sent.` });
    } catch (error) {
      setNotice({ tone: 'bad', text: `Governance preflight blocked: ${messageOf(error)} No transaction was sent.` });
    } finally {
      setBusy(false);
    }
  }

  async function submitRoleChange() {
    if (!prepared || !outerGas) return;
    setBusy(true);
    try {
      assertSepolia();
      const active = await connectWallet();
      if (active.toLowerCase() !== BROADCASTER.toLowerCase()) throw new Error('Select the existing Broadcaster account in MetaMask before submission.');
      const { publicClient, walletClient } = makeClients(BROADCASTER);
      const rbac = new RuntimeRBAC(publicClient, walletClient, getAddress(accountAddress), sepolia, OWNER);
      const result = await rbac.roleConfigBatchRequestAndApprove(prepared.metaTx, { from: BROADCASTER, gas: outerGas });
      setLastGovernanceHash(result.hash);
      setNotice({ tone: 'info', text: `Governance transaction submitted (${result.hash}). Waiting for receipt and inner execution status; do not resubmit.` });
      setPrepared(null);
      setOuterGas(null);
      await rbac.waitForTransactionAndAssertInner(result, { abi: ALL_ERROR_ABI });
      setNotice({ tone: 'good', text: `${prepared.label} completed successfully on-chain. Refreshing role and wallet state.` });
      await inspectAccount();
    } catch (error) {
      setNotice({ tone: 'bad', text: `${messageOf(error)} If a transaction hash was submitted, preserve it and inspect its inner outcome; do not retry automatically.` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`setup-page${embedded ? ' embedded-setup' : ''}`}>
      {!embedded && <header className="setup-header">
        <a className="setup-wordmark" href="/" aria-label="Four Eyes dashboard"><span className="setup-mark">4E</span><span>Four Eyes <small>CONTROL ROOM</small></span></a>
        <div className="setup-header-actions">
          <span className={`setup-network ${onSepolia ? 'is-good' : ''}`}>SEP · {chainId ?? 'WALLET OFFLINE'}</span>
          <a className="setup-link" href="/">Payments desk</a>
        </div>
      </header>}

      <main className="setup-main">
        <section className={`setup-intro${embedded ? ' embedded-intro' : ''}`}>
          <p className="setup-kicker">{embedded ? 'ON-CHAIN OPERATIONS / SEPOLIA ONLY' : 'LOCAL WALLET UTILITY / SEPOLIA ONLY'}</p>
          <h1>{embedded ? <>Treasury <em>setup</em></> : <>Treasury<br /><em>setup</em></>}</h1>
          <p>Inspect, deploy and configure the governed account using the installed Bloxchain SDK. Every state change stops at MetaMask for manual approval.</p>
          {embedded && <button className="btn btn-quiet embedded-back" onClick={onClose}>Back to invoice desk</button>}
        </section>

        <section className="setup-wallet-bar" aria-label="Wallet connection">
          <div>
            <span className="setup-label">CONNECTED WALLET</span>
            <strong>{connectedAddress ? `${shortAddress(connectedAddress)}${connectedAddress.toLowerCase() === OWNER.toLowerCase() ? ' · OWNER' : connectedAddress.toLowerCase() === BROADCASTER.toLowerCase() ? ' · BROADCASTER' : ''}` : 'Not connected'}</strong>
          </div>
          <div className="setup-wallet-buttons">
            {chainId !== null && !onSepolia && <button className="setup-button secondary" disabled={busy} onClick={switchToSepolia}>Switch to Sepolia</button>}
            <button className="setup-button primary" disabled={busy} onClick={connect}>{connectedAddress ? 'Refresh wallet' : 'Connect MetaMask'}</button>
          </div>
        </section>

        {notice && <div className={`setup-notice ${notice.tone}`} role="status">{notice.text}</div>}

        <section className="setup-section">
          <div className="setup-section-heading"><span>01</span><div><h2>Inspect a Treasury</h2><p>Permissioned views use the Owner address as the read caller. No signer is needed for inspection.</p></div></div>
          <div className="setup-form-row">
            <label className="setup-field grow"><span>TREASURY ADDRESS</span><input value={accountAddress} onChange={(event) => { setAccountAddress(event.target.value as Address); setRoles([]); setInspection(null); setPreflight(null); setPrepared(null); }} spellCheck={false} /></label>
            <button className="setup-button secondary align-end" disabled={busy || !onSepolia || !accountValid} onClick={() => inspectAccount()}>Read on-chain state</button>
          </div>
          {inspection && <>
            <dl className="setup-facts">
              <div><dt>Owner</dt><dd>{inspection.owner}</dd></div>
              <div><dt>Broadcasters</dt><dd>{inspection.broadcasters.join(', ') || 'None reported'}</dd></div>
              <div><dt>Recovery</dt><dd>{inspection.recovery}</dd></div>
              <div><dt>Time lock</dt><dd>{inspection.timelock} sec</dd></div>
              <div><dt>Protocol</dt><dd>{inspection.protocol}</dd></div>
            </dl>
            <div className="setup-table-wrap"><table className="setup-table"><thead><tr><th>ROLE</th><th>HASH</th><th>WALLETS</th><th>STATUS</th></tr></thead><tbody>
              {roles.map((role) => <tr key={role.hash}><td>{role.name}</td><td className="mono">{role.hash}</td><td>{role.walletCount} / {role.capacity}</td><td>{role.protectedRole ? 'Protected' : 'Custom'}</td></tr>)}
              {!roles.length && <tr><td colSpan={4}>Role membership has not been verified.</td></tr>}
            </tbody></table></div>
            <div className="setup-members"><div><b>MAKER</b><span>{makerRoleWallets.length ? makerRoleWallets.join(', ') : rolesByName.has('MAKER') ? 'No wallet assigned' : 'Role absent'}</span></div><div><b>CHECKER</b><span>{checkerRoleWallets.length ? checkerRoleWallets.join(', ') : rolesByName.has('CHECKER') ? 'No wallet assigned' : 'Role absent'}</span></div></div>
          </>}
        </section>

        <section className="setup-section">
          <div className="setup-section-heading"><span>02</span><div><h2>Deploy Treasury V2</h2><p>Official BasicFactory clone. The connected Owner becomes the account Owner. Broadcaster, Recovery and one-day timelock are pinned in the initialization.</p></div></div>
          <div className="setup-deploy-spec"><div><span>PLATFORM LABEL ONLY</span><b>Four Eyes Treasury V2</b></div><div><span>OWNER</span><b>{OWNER}</b></div><div><span>BROADCASTER</span><b>{BROADCASTER}</b></div><div><span>RECOVERY</span><b>{RECOVERY}</b></div><div><span>TIME LOCK</span><b>86,400 seconds</b></div></div>
          <p className="setup-footnote">The BasicFactory clone initializer has no account-name argument; apply this display label in the Platform after verifying deployment.</p>
          <div className="setup-actions">
            <button className="setup-button secondary" disabled={busy || !onSepolia || connectedAddress?.toLowerCase() !== OWNER.toLowerCase()} onClick={runDeploymentPreflight}>Run deployment preflight</button>
            <button className="setup-button primary" disabled={busy || !preflight || connectedAddress?.toLowerCase() !== OWNER.toLowerCase()} onClick={deployTreasury}>Deploy with MetaMask</button>
          </div>
          {preflight && <div className="setup-preflight">
            <div><span>FACTORY</span><code>{preflight.factory}</code></div><div><span>IMPLEMENTATION</span><code>{preflight.implementation}</code></div>
            <div><span>ESTIMATED GAS</span><b>{preflight.estimatedGas?.toLocaleString() ?? 'RPC estimate unavailable'}</b></div><div><span>SDK SEND LIMIT</span><b>{preflight.sendGas.toLocaleString()}</b></div>
            <div><span>MAX FEE</span><b>{formatGwei(preflight.maxFee)} gwei</b></div><div><span>UPPER-BOUND GAS COST</span><b>{formatEther(preflight.sendGas * preflight.maxFee)} ETH</b></div>
            <div><span>OWNER BALANCE</span><b>{formatEther(preflight.ownerBalance)} ETH</b></div><div><span>SIMULATED ADDRESS</span><code>{preflight.simulatedAddress}</code></div>
          </div>}
        </section>

        <section className="setup-section">
          <div className="setup-section-heading"><span>03</span><div><h2>Configure roles</h2><p>Separate Owner EIP-712 signature from Broadcaster transaction. The tool simulates the inner self-call and full governance handler, then verifies inner execution after mining.</p></div></div>
          <div className="setup-caution">Role changes are disabled on the preserved old Treasury. Deploy and verify Treasury V2 first. Each operation is a separate transaction: create MAKER, add Maker, create CHECKER, add Checker.</div>
          <label className="setup-field gas-field"><span>INNER EXECUTION GAS LIMIT · TxParams.gasLimit</span><input inputMode="numeric" value={innerGasText} onChange={(event) => { setInnerGasText(event.target.value.replace(/[^0-9]/g, '')); setPrepared(null); setOuterGas(null); }} /><small>This is the account's inner self-call budget, not the MetaMask transaction gas. Zero is rejected.</small></label>
          <div className="setup-role-actions">
            <button className="setup-button role-button" disabled={busy || !deployment || !onSepolia || connectedAddress?.toLowerCase() !== OWNER.toLowerCase() || rolesByName.has('MAKER')} onClick={() => signRoleChange('create-maker')}>1 · Create MAKER</button>
            <button className="setup-button role-button" disabled={busy || !deployment || !rolesByName.has('MAKER') || makerRoleWallets.some((wallet) => wallet.toLowerCase() === MAKER.toLowerCase()) || connectedAddress?.toLowerCase() !== OWNER.toLowerCase()} onClick={() => signRoleChange('add-maker')}>2 · Assign Maker wallet</button>
            <button className="setup-button role-button" disabled={busy || !deployment || !rolesByName.has('MAKER') || !makerRoleWallets.some((wallet) => wallet.toLowerCase() === MAKER.toLowerCase()) || rolesByName.has('CHECKER') || connectedAddress?.toLowerCase() !== OWNER.toLowerCase()} onClick={() => signRoleChange('create-checker')}>3 · Create CHECKER</button>
            <button className="setup-button role-button" disabled={busy || !deployment || !rolesByName.has('CHECKER') || checkerRoleWallets.some((wallet) => wallet.toLowerCase() === CHECKER.toLowerCase()) || connectedAddress?.toLowerCase() !== OWNER.toLowerCase()} onClick={() => signRoleChange('add-checker')}>4 · Assign Checker wallet</button>
            <button className="setup-button role-button" disabled={busy || !deployment || !makerRoleWallets.some((wallet) => wallet.toLowerCase() === MAKER.toLowerCase()) || makerRequestGrant || connectedAddress?.toLowerCase() !== OWNER.toLowerCase()} onClick={() => signRoleChange('grant-maker-request')}>5 · Grant Maker request step</button>
            <button className="setup-button role-button" disabled={busy || !deployment || !checkerRoleWallets.some((wallet) => wallet.toLowerCase() === CHECKER.toLowerCase()) || checkerApprovalGrant || connectedAddress?.toLowerCase() !== OWNER.toLowerCase()} onClick={() => signRoleChange('grant-checker-approval')}>6 · Grant Checker approval step</button>
          </div>
          <div className="setup-grant-status"><span>MAKER request grant: <b>{makerRequestGrant ? 'verified' : 'not verified'}</b></span><span>CHECKER approval grant: <b>{checkerApprovalGrant ? 'verified' : 'not verified'}</b></span><span>BROADCASTER execute-meta-approval: <b>{broadcasterApprovalGrant ? 'verified' : 'not verified'}</b></span></div>
          {prepared && <div className="setup-governance">
            <p><b>{prepared.label}</b> · Owner signature captured in page memory only. Meta-transaction inner gas: {prepared.innerGas.toLocaleString()}.</p>
            <div className="setup-actions"><button className="setup-button secondary" disabled={busy} onClick={simulateRoleSubmission}>Simulate as Broadcaster</button><button className="setup-button primary" disabled={busy || !outerGas || connectedAddress?.toLowerCase() !== BROADCASTER.toLowerCase()} onClick={submitRoleChange}>Submit with MetaMask</button></div>
            {outerGas && <p className="setup-success-line">Complete governance simulation passed. Outer transaction gas set to {outerGas.toLocaleString()}. Connect/select the Broadcaster account to submit.</p>}
          </div>}
          {lastGovernanceHash && <p className="setup-success-line">Last governance transaction: <a href={`https://sepolia.etherscan.io/tx/${lastGovernanceHash}`} target="_blank" rel="noreferrer">{lastGovernanceHash}</a></p>}
        </section>

        <PaymentWorkflow
          accountAddress={accountAddress}
          connectedAddress={connectedAddress}
          ready={Boolean(deployment && makerRoleWallets.some((wallet) => wallet.toLowerCase() === MAKER.toLowerCase()) && checkerRoleWallets.some((wallet) => wallet.toLowerCase() === CHECKER.toLowerCase()) && makerRequestGrant && checkerApprovalGrant && broadcasterApprovalGrant)}
        />

        <section className="setup-section final-note">
          <div className="setup-section-heading"><span>05</span><div><h2>Payment policy boundary</h2><p>Native transfers are not recipient-whitelist gated by the installed contract implementation. Maker–Checker authorization does not make the destination list an on-chain control.</p></div></div>
          <p>Do not fund or run a real invoice payment until the account’s actual schemas, action grants, approval gates, inner gas, and independent Maker/Checker behavior are read and simulated. This page does not claim recipient allowlisting is enforced.</p>
        </section>
      </main>
      {!embedded && <footer className="setup-footer"><span>FOUR EYES / SEPOLIA ONLY</span><a href="/">Return to invoice desk</a></footer>}
    </div>
  );
}

type PaymentWorkflowProps = {
  accountAddress: Address;
  connectedAddress: Address | null;
  ready: boolean;
};

type FundingPreview = { amount: bigint; gas: bigint; maxFee: bigint; ownerBalance: bigint };
type PaymentRequest = { txId: bigint; hash: Hex; target: Address; value: bigint; releaseTime: bigint };

function PaymentWorkflow({ accountAddress, connectedAddress, ready }: PaymentWorkflowProps) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Notice>({ tone: 'info', text: 'Funding and payments unlock only after the new Treasury and all three role grants are verified.' });
  const [fundAmountText, setFundAmountText] = useState('0.0005');
  const [fundingPreview, setFundingPreview] = useState<FundingPreview | null>(null);
  const [fundingHash, setFundingHash] = useState<Hex | null>(null);
  const [recipientText, setRecipientText] = useState('');
  const [paymentAmountText, setPaymentAmountText] = useState('0.0001');
  const [requestGas, setRequestGas] = useState<bigint | null>(null);
  const [paymentRequest, setPaymentRequest] = useState<PaymentRequest | null>(null);
  const [signedApproval, setSignedApproval] = useState<MetaTransaction | null>(null);
  const [executionGas, setExecutionGas] = useState<bigint | null>(null);
  const [settlement, setSettlement] = useState<{ hash: Hex; recipientDelta: bigint; status: string } | null>(null);

  function requireSepolia(): void {
    if (!window.ethereum) throw new Error('MetaMask is not available in this browser.');
    if (!isAddress(accountAddress)) throw new Error('Treasury address is invalid.');
  }

  function requiredAccount(expected: Address): void {
    if (!connectedAddress || connectedAddress.toLowerCase() !== expected.toLowerCase()) {
      throw new Error(`Connect/select ${shortAddress(expected)} in MetaMask for this step.`);
    }
  }

  async function simulateFunding(): Promise<FundingPreview> {
    requireSepolia();
    requiredAccount(OWNER);
    const amount = parseEther(fundAmountText);
    if (amount <= 0n) throw new Error('Funding amount must be greater than zero.');
    const { publicClient } = makeClients(OWNER);
    if (await publicClient.getChainId() !== sepolia.id) throw new Error('Switch MetaMask to Sepolia.');
    const code = await publicClient.getCode({ address: accountAddress });
    if (!code || code === '0x') throw new Error('Treasury has no deployed code.');
    const [gas, fees, ownerBalance] = await Promise.all([
      publicClient.estimateGas({ account: OWNER, to: accountAddress, value: amount }),
      publicClient.estimateFeesPerGas(),
      publicClient.getBalance({ address: OWNER }),
    ]);
    const maxFee = fees.maxFeePerGas ?? fees.gasPrice ?? 0n;
    if (maxFee <= 0n) throw new Error('Could not read a valid gas price.');
    await publicClient.call({ account: OWNER, to: accountAddress, value: amount, gas });
    if (ownerBalance < amount + gas * maxFee) throw new Error('Owner balance is below the funding value plus estimated gas.');
    return { amount, gas, maxFee, ownerBalance };
  }

  async function runFundingPreflight() {
    setBusy(true);
    setFundingPreview(null);
    try {
      const preview = await simulateFunding();
      setFundingPreview(preview);
      setMessage({ tone: 'good', text: `Native transfer simulation passed. Estimated cost ceiling: ${formatEther(preview.amount + preview.gas * preview.maxFee)} ETH. No transaction was sent.` });
    } catch (error) {
      setMessage({ tone: 'bad', text: `Funding preflight blocked: ${messageOf(error)}` });
    } finally {
      setBusy(false);
    }
  }

  async function submitFunding() {
    setBusy(true);
    try {
      const preview = await simulateFunding();
      const { publicClient, walletClient } = makeClients(OWNER);
      const before = await publicClient.getBalance({ address: accountAddress });
      setMessage({ tone: 'info', text: 'Preflight repeated. MetaMask will ask the Owner to approve the Sepolia funding transfer.' });
      const hash = await walletClient.sendTransaction({ account: OWNER, chain: sepolia, to: accountAddress, value: preview.amount, gas: preview.gas, type: 'eip1559', kzg: undefined });
      setFundingHash(hash);
      setFundingPreview(null);
      setMessage({ tone: 'info', text: `Funding submitted (${hash}); waiting for the receipt. Do not resubmit.` });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== 'success') throw new Error(`Funding transaction reverted: ${hash}`);
      const after = await publicClient.getBalance({ address: accountAddress });
      if (after <= before) throw new Error(`Receipt succeeded but Treasury balance did not increase. Preserve ${hash}.`);
      setFundingPreview(null);
      setMessage({ tone: 'good', text: `Funding verified. Treasury balance increased by ${formatEther(after - before)} ETH.` });
    } catch (error) {
      setMessage({ tone: 'bad', text: `${messageOf(error)} If MetaMask submitted a transaction, preserve its hash and do not retry automatically.` });
    } finally {
      setBusy(false);
    }
  }

  async function simulateMakerRequest(): Promise<{ target: Address; value: bigint; gas: bigint }> {
    requireSepolia();
    requiredAccount(MAKER);
    if (!ready) throw new Error('On-chain MAKER, CHECKER and BROADCASTER permissions are not all verified.');
    if (!isAddress(recipientText)) throw new Error('Enter a valid recipient address.');
    const target = getAddress(recipientText);
    if (target.toLowerCase() === accountAddress.toLowerCase()) throw new Error('Treasury cannot be its own payment recipient.');
    const value = parseEther(paymentAmountText);
    if (value <= 0n) throw new Error('Payment amount must be greater than zero.');
    const { publicClient } = makeClients(MAKER);
    if (await publicClient.getChainId() !== sepolia.id) throw new Error('Switch MetaMask to Sepolia.');
    const treasuryBalance = await publicClient.getBalance({ address: accountAddress });
    if (treasuryBalance < value) throw new Error('Treasury balance is below the requested payment amount.');
    const reader = new GuardController(publicClient, undefined, accountAddress, sepolia, OWNER);
    const pending = await reader.getPendingTransactions();
    for (const txId of pending) {
      const record = await reader.getTransaction(txId);
      if (record.params.requester.toLowerCase() === MAKER.toLowerCase() && record.params.target.toLowerCase() === target.toLowerCase() && record.params.value === value && record.params.executionSelector.toLowerCase() === EngineBlox.NATIVE_TRANSFER_SELECTOR.toLowerCase()) {
        throw new Error(`An identical Maker request is already pending as ${txId}. Do not post a duplicate.`);
      }
    }
    const [estimate, fees, makerBalance, latestBlock] = await Promise.all([
      publicClient.estimateContractGas({
      address: accountAddress,
      abi: ABIS.GuardController,
      functionName: 'executeWithTimeLock',
      args: [target, value, EngineBlox.NATIVE_TRANSFER_SELECTOR, '0x', 60_000n, EngineBlox.NATIVE_TRANSFER_OPERATION],
      account: MAKER,
      }),
      publicClient.estimateFeesPerGas(),
      publicClient.getBalance({ address: MAKER }),
      publicClient.getBlock(),
    ]);
    const gas = estimate + estimate / 5n;
    const maxFee = fees.maxFeePerGas ?? fees.gasPrice ?? 0n;
    if (gas > latestBlock.gasLimit) throw new Error(`Maker request gas ${gas.toLocaleString()} exceeds the latest block gas limit ${latestBlock.gasLimit.toLocaleString()}.`);
    if (maxFee <= 0n || makerBalance < gas * maxFee) throw new Error('Maker balance is below the request transaction gas cost.');
    await publicClient.simulateContract({
      address: accountAddress,
      abi: ABIS.GuardController,
      functionName: 'executeWithTimeLock',
      args: [target, value, EngineBlox.NATIVE_TRANSFER_SELECTOR, '0x', 60_000n, EngineBlox.NATIVE_TRANSFER_OPERATION],
      account: MAKER,
      gas,
    });
    return { target, value, gas };
  }

  async function runRequestPreflight() {
    setBusy(true);
    setRequestGas(null);
    setPaymentRequest(null);
    setSignedApproval(null);
    setExecutionGas(null);
    setSettlement(null);
    try {
      const preview = await simulateMakerRequest();
      setRequestGas(preview.gas);
      setMessage({ tone: 'good', text: `Maker request simulation passed. Outer gas: ${preview.gas.toLocaleString()}; inner native transfer gas: 60,000. The request keeps the account's one-day timelock.` });
    } catch (error) {
      setMessage({ tone: 'bad', text: `Maker request preflight blocked: ${messageOf(error)}` });
    } finally {
      setBusy(false);
    }
  }

  async function postPaymentRequest() {
    if (!requestGas) return;
    setBusy(true);
    try {
      const preview = await simulateMakerRequest();
      const { publicClient, walletClient } = makeClients(MAKER);
      const guard = new GuardController(publicClient, walletClient, accountAddress, sepolia, OWNER);
      setMessage({ tone: 'info', text: 'Request simulation repeated. MetaMask will ask Maker to post the time-locked request.' });
      const result = await guard.executeWithTimeLock(preview.target, preview.value, EngineBlox.NATIVE_TRANSFER_SELECTOR, '0x', 60_000n, EngineBlox.NATIVE_TRANSFER_OPERATION, { from: MAKER, gas: requestGas });
      setRequestGas(null);
      setMessage({ tone: 'info', text: `Maker request submitted (${result.hash}); waiting for confirmation. Do not resubmit.` });
      const receipt = await result.wait();
      if (receipt.status !== 'success') throw new Error(`Maker request transaction reverted: ${result.hash}`);
      let txId = txIdFromReceipt(receipt, { address: accountAddress });
      if (txId === undefined) {
        const reader = new GuardController(publicClient, undefined, accountAddress, sepolia, OWNER);
        const pending = await reader.getPendingTransactions();
        for (const candidate of [...pending].sort((a, b) => a > b ? -1 : 1)) {
          const record = await reader.getTransaction(candidate);
          if (record.params.requester.toLowerCase() === MAKER.toLowerCase() && record.params.target.toLowerCase() === preview.target.toLowerCase() && record.params.value === preview.value) {
            txId = candidate;
            break;
          }
        }
      }
      if (txId === undefined) throw new Error(`Request mined but no request ID could be resolved. Preserve ${result.hash}; do not retry.`);
      const reader = new GuardController(publicClient, undefined, accountAddress, sepolia, OWNER);
      const record = await reader.getTransaction(txId);
      if (record.status !== TxStatus.PENDING) throw new Error(`Request ${txId} is ${txStatusName(record.status)}, not pending.`);
      setPaymentRequest({ txId, hash: result.hash, target: preview.target, value: preview.value, releaseTime: record.releaseTime });
      setRequestGas(null);
      setMessage({ tone: 'good', text: `Request ${txId} is verified pending. Earliest execution: ${new Date(Number(record.releaseTime) * 1000).toLocaleString()}.` });
    } catch (error) {
      setMessage({ tone: 'bad', text: `${messageOf(error)} If the wallet submitted a transaction, preserve its hash and do not retry automatically.` });
    } finally {
      setBusy(false);
    }
  }

  async function signCheckerApproval() {
    if (!paymentRequest) return;
    setBusy(true);
    try {
      requireSepolia();
      requiredAccount(CHECKER);
      const { publicClient, walletClient } = makeClients(CHECKER);
      if (await publicClient.getChainId() !== sepolia.id) throw new Error('Switch MetaMask to Sepolia.');
      const reader = new GuardController(publicClient, undefined, accountAddress, sepolia, OWNER);
      const current = await reader.getTransaction(paymentRequest.txId);
      if (current.status !== TxStatus.PENDING) throw new Error(`Request is ${txStatusName(current.status)}, not pending.`);
      const deadline = await metaTxDeadlineFor(publicClient, 172_800n);
      const params = await reader.createMetaTxParams(accountAddress, GUARD_CONTROLLER_FUNCTION_SELECTORS.APPROVE_TIMELOCK_EXECUTION_META_SELECTOR, TxAction.SIGN_META_APPROVE, deadline, 0n, CHECKER);
      const unsigned = await reader.generateUnsignedMetaTransactionForExisting(paymentRequest.txId, params);
      setMessage({ tone: 'info', text: 'MetaMask will ask Checker to sign the approval. This is an EIP-712 signature, not a transaction.' });
      const signer = new MetaTransactionSigner(publicClient, walletClient, accountAddress, sepolia);
      const signed = await signer.signMetaTransactionWithWallet(unsigned);
      setSignedApproval(signed);
      setMessage({ tone: 'good', text: 'Checker approval signature is ready in page memory. It does not move funds and expires after the signed validity window.' });
    } catch (error) {
      setMessage({ tone: 'bad', text: messageOf(error) });
    } finally {
      setBusy(false);
    }
  }

  async function simulateBroadcasterExecution(): Promise<bigint> {
    requireSepolia();
    if (!paymentRequest || !signedApproval) throw new Error('Create a Maker request and collect the Checker signature first.');
    const { publicClient } = makeClients(BROADCASTER);
    if (await publicClient.getChainId() !== sepolia.id) throw new Error('Switch MetaMask to Sepolia.');
    const block = await publicClient.getBlock();
    if (block.timestamp < paymentRequest.releaseTime) throw new Error(`The one-day timelock is still active until ${new Date(Number(paymentRequest.releaseTime) * 1000).toLocaleString()}. Early execution is blocked.`);
    const reader = new GuardController(publicClient, undefined, accountAddress, sepolia, OWNER);
    const current = await reader.getTransaction(paymentRequest.txId);
    if (current.status !== TxStatus.PENDING) throw new Error(`Request is ${txStatusName(current.status)}, not pending.`);
    const estimate = await publicClient.estimateContractGas({ address: accountAddress, abi: ABIS.GuardController, functionName: 'approveTimeLockExecutionWithMetaTx', args: [signedApproval], account: BROADCASTER });
    const gas = estimate + estimate / 5n;
    const [fees, broadcasterBalance, latestBlock] = await Promise.all([publicClient.estimateFeesPerGas(), publicClient.getBalance({ address: BROADCASTER }), publicClient.getBlock()]);
    const maxFee = fees.maxFeePerGas ?? fees.gasPrice ?? 0n;
    if (gas > latestBlock.gasLimit) throw new Error(`Broadcaster execution gas ${gas.toLocaleString()} exceeds the latest block gas limit ${latestBlock.gasLimit.toLocaleString()}.`);
    if (maxFee <= 0n || broadcasterBalance < gas * maxFee) throw new Error('Broadcaster balance is below the simulated execution gas requirement.');
    await publicClient.simulateContract({ address: accountAddress, abi: ABIS.GuardController, functionName: 'approveTimeLockExecutionWithMetaTx', args: [signedApproval], account: BROADCASTER, gas });
    return gas;
  }

  async function runExecutionPreflight() {
    setBusy(true);
    setExecutionGas(null);
    try {
      const gas = await simulateBroadcasterExecution();
      setExecutionGas(gas);
      setMessage({ tone: 'good', text: `Full Broadcaster approval call simulated. Outer transaction gas: ${gas.toLocaleString()}; timelock has elapsed. No transaction was sent.` });
    } catch (error) {
      setMessage({ tone: 'bad', text: `Execution preflight blocked: ${messageOf(error)}` });
    } finally {
      setBusy(false);
    }
  }

  async function executePayment() {
    if (!paymentRequest || !signedApproval || !executionGas) return;
    setBusy(true);
    try {
      requireSepolia();
      requiredAccount(BROADCASTER);
      const gas = await simulateBroadcasterExecution();
      const { publicClient, walletClient } = makeClients(BROADCASTER);
      const before = await publicClient.getBalance({ address: paymentRequest.target });
      const guard = new GuardController(publicClient, walletClient, accountAddress, sepolia, OWNER);
      setMessage({ tone: 'info', text: 'Broadcaster simulation repeated. MetaMask will ask you to submit the signed approval.' });
      const result = await guard.approveTimeLockExecutionWithMetaTx(signedApproval, { from: BROADCASTER, gas });
      setExecutionGas(null);
      setMessage({ tone: 'info', text: `Approval submitted (${result.hash}); verifying inner execution. Do not resubmit.` });
      await guard.waitForTransactionAndAssertInner(result, { abi: ALL_ERROR_ABI });
      const [after, current] = await Promise.all([publicClient.getBalance({ address: paymentRequest.target }), guard.getTransaction(paymentRequest.txId)]);
      const outcome = txStatusName(current.status);
      if (outcome !== 'COMPLETED') throw new Error(`Outer transaction mined but request status is ${outcome}; preserve ${result.hash}.`);
      setSettlement({ hash: result.hash, recipientDelta: after - before, status: outcome });
      setExecutionGas(null);
      setMessage({ tone: 'good', text: `Payment execution verified on-chain. Inner request status: ${outcome}; recipient balance delta: ${formatEther(after - before)} ETH.` });
    } catch (error) {
      setMessage({ tone: 'bad', text: `${messageOf(error)} If a transaction was submitted, preserve its hash and do not retry automatically.` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="setup-section">
      <div className="setup-section-heading"><span>04</span><div><h2>Fund and pay</h2><p>MetaMask-only Sepolia transfers. The payment path uses Maker request → Checker signature → Broadcaster execution; the one-day timelock is never skipped.</p></div></div>
      <div className="setup-notice info">Recipient allowlisting is not enforced for native transfers by this contract. The Checker must verify recipient and amount independently; this is not an on-chain destination control.</div>
      <div className="setup-subflow">
        <h3>Fund Treasury</h3>
        <p>Send only the test ETH needed for a verified invoice. This transfer is an ordinary Owner-approved Sepolia transaction.</p>
        <div className="setup-form-row">
          <label className="setup-field grow"><span>AMOUNT · ETH</span><input inputMode="decimal" value={fundAmountText} onChange={(event) => { setFundAmountText(event.target.value); setFundingPreview(null); }} /></label>
          <button className="setup-button secondary align-end" disabled={busy || !connectedAddress || !isAddress(accountAddress)} onClick={runFundingPreflight}>Simulate funding</button>
          <button className="setup-button primary align-end" disabled={busy || !fundingPreview || connectedAddress?.toLowerCase() !== OWNER.toLowerCase()} onClick={submitFunding}>Fund with MetaMask</button>
        </div>
        {fundingPreview && <p className="setup-success-line">Simulated value {formatEther(fundingPreview.amount)} ETH · gas {fundingPreview.gas.toLocaleString()} · current max-fee cost ceiling {formatEther(fundingPreview.gas * fundingPreview.maxFee)} ETH.</p>}
        {fundingHash && <p className="setup-success-line">Funding receipt: <a href={`https://sepolia.etherscan.io/tx/${fundingHash}`} target="_blank" rel="noreferrer">{fundingHash}</a></p>}
      </div>
      <div className="setup-subflow">
        <h3>Maker–Checker native payment</h3>
        {!ready && <p className="setup-caution inline-caution">Locked until Treasury V2 is verified and MAKER, CHECKER, and Broadcaster execution permissions are read back on-chain.</p>}
        <div className="setup-payment-form">
          <label className="setup-field"><span>RECIPIENT ADDRESS</span><input value={recipientText} onChange={(event) => { setRecipientText(event.target.value); setRequestGas(null); }} spellCheck={false} /></label>
          <label className="setup-field"><span>AMOUNT · ETH</span><input inputMode="decimal" value={paymentAmountText} onChange={(event) => { setPaymentAmountText(event.target.value); setRequestGas(null); }} /></label>
        </div>
        <div className="setup-actions">
          <button className="setup-button secondary" disabled={busy || !ready || !connectedAddress || Boolean(paymentRequest)} onClick={runRequestPreflight}>Simulate Maker request</button>
          <button className="setup-button primary" disabled={busy || !requestGas || connectedAddress?.toLowerCase() !== MAKER.toLowerCase()} onClick={postPaymentRequest}>Post with Maker</button>
        </div>
        {requestGas && <p className="setup-success-line">Maker outer gas limit: {requestGas.toLocaleString()} · inner transfer gas: 60,000. No request has been posted yet.</p>}
        {paymentRequest && <div className="setup-payment-record">
          <p>Request <b>#{paymentRequest.txId.toString()}</b> · <span>{formatEther(paymentRequest.value)} ETH</span> to <code>{paymentRequest.target}</code></p>
          <p>Status: pending · Earliest execution: <b>{new Date(Number(paymentRequest.releaseTime) * 1000).toLocaleString()}</b></p>
          <a href={`https://sepolia.etherscan.io/tx/${paymentRequest.hash}`} target="_blank" rel="noreferrer">Maker request transaction</a>
        </div>}
        {paymentRequest && <div className="setup-actions">
          <button className="setup-button secondary" disabled={busy || connectedAddress?.toLowerCase() !== CHECKER.toLowerCase() || Boolean(signedApproval)} onClick={signCheckerApproval}>Sign as Checker</button>
          <button className="setup-button secondary" disabled={busy || !signedApproval || !paymentRequest} onClick={runExecutionPreflight}>Simulate as Broadcaster</button>
          <button className="setup-button primary" disabled={busy || !executionGas || connectedAddress?.toLowerCase() !== BROADCASTER.toLowerCase()} onClick={executePayment}>Execute with MetaMask</button>
        </div>}
        {signedApproval && <p className="setup-success-line">Checker EIP-712 signature is held in page memory only. It expires after its two-day validity window; signing does not submit or execute a transaction.</p>}
        {settlement && <div className="setup-payment-record verified"><p>Inner status: <b>{settlement.status}</b> · Recipient balance change: <b>{formatEther(settlement.recipientDelta)} ETH</b></p><a href={`https://sepolia.etherscan.io/tx/${settlement.hash}`} target="_blank" rel="noreferrer">Broadcaster execution transaction</a></div>}
      </div>
      <div className={`setup-notice ${message.tone}`} role="status">{message.text}</div>
    </section>
  );
}
