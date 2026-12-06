import 'dotenv/config';
import {
  EngineBlox,
  MetaTransactionSigner,
  RuntimeRBAC,
  RUNTIME_RBAC_FUNCTION_SELECTORS,
  RUNTIME_RBAC_OPERATION_TYPES,
  RoleConfigActionType,
  TxAction,
  encodeCreateRole,
  metaTxDeadlineFor,
  roleConfigBatchExecutionParams,
} from '@bloxchain/sdk';
import { ABIS } from '@bloxchain/sdk/abi';
import { createPublicClient, createWalletClient, custom, getAddress, http, type Address, type Hex } from 'viem';
import { sepolia } from 'viem/chains';

const Treasury = getAddress(process.env.ACCOUNT_ADDRESS ?? '0x4F978c9265f9399732cECd7Bdf9b3BEf40b99621');
const Owner = getAddress('0x25eFD085E3f1c293D3eAA994769795aaf53d614e');
const Broadcaster = getAddress('0x8E25Cf33D58d091F9e8ba2AaD5c512a51B6B9Ee6');

async function main() {
  if (!process.env.RPC_URL) throw new Error('RPC_URL is not configured');
  const publicClient = createPublicClient({ chain: sepolia, transport: http(process.env.RPC_URL) });
  if (await publicClient.getChainId() !== sepolia.id) throw new Error('RPC_URL is not Sepolia');
  const code = await publicClient.getCode({ address: Treasury });
  if (!code || code === '0x') throw new Error('Fresh Treasury has no deployed bytecode');

  const rbac = new RuntimeRBAC(publicClient, undefined, Treasury, sepolia, Owner);
  const owner = await rbac.owner();
  const broadcasters = await rbac.getBroadcasters();
  const protocol = await rbac.protocolVersion();
  const roles = await rbac.getSupportedRoles();
  if (owner.toLowerCase() !== Owner.toLowerCase()) throw new Error('Treasury Owner does not match configured Owner');
  if (!broadcasters.some((address) => address.toLowerCase() === Broadcaster.toLowerCase())) throw new Error('Treasury Broadcaster does not match configured Broadcaster');

  const actionData = encodeCreateRole(publicClient, Treasury, 'MAKER', 1n);
  const actions = [{ actionType: RoleConfigActionType.CREATE_ROLE, data: actionData }];
  const executionParams = roleConfigBatchExecutionParams(publicClient, Treasury, actions);
  const args = [actions.map((action) => ({ actionType: Number(action.actionType), data: action.data }))];

  let estimate: bigint;
  try {
    estimate = await publicClient.estimateContractGas({
      address: Treasury,
      abi: ABIS.RuntimeRBAC,
      functionName: 'executeRoleConfigBatch',
      args,
      account: Treasury,
    });
  } catch (error) {
    throw new Error(`Direct CREATE MAKER self-call estimate failed: ${(error as Error).message}`);
  }

  await publicClient.simulateContract({
    address: Treasury,
    abi: ABIS.RuntimeRBAC,
    functionName: 'executeRoleConfigBatch',
    args,
    account: Treasury,
  });

  const deadline = await metaTxDeadlineFor(publicClient, 1800n);
  const metaParams = await rbac.createMetaTxParams(
    Treasury,
    RUNTIME_RBAC_FUNCTION_SELECTORS.ROLE_CONFIG_BATCH_META_SELECTOR,
    TxAction.SIGN_META_REQUEST_AND_APPROVE,
    deadline,
    0n,
    Owner,
  );
  const innerGas = estimate + estimate / 5n;
  const unsigned = await rbac.generateUnsignedMetaTransactionForNew(
    Owner,
    Treasury,
    0n,
    innerGas,
    RUNTIME_RBAC_OPERATION_TYPES.ROLE_CONFIG_BATCH,
    RUNTIME_RBAC_FUNCTION_SELECTORS.ROLE_CONFIG_BATCH_EXECUTE_SELECTOR,
    executionParams,
    metaParams,
  );

  console.log(JSON.stringify({
    treasury: Treasury,
    owner: owner,
    broadcaster: Broadcaster,
    protocol,
    supportedRoles: roles,
    directInnerEstimate: estimate.toString(),
    innerGasUsedForUnsignedMeta: innerGas.toString(),
    outerRole: 'READ_ONLY_UNSIGNED',
    unsignedMetaMessage: unsigned.message,
    unsignedExecutionSelector: unsigned.txRecord.params.executionSelector,
    unsignedGasLimit: unsigned.txRecord.params.gasLimit.toString(),
    unsignedNonce: unsigned.params.nonce.toString(),
    unsignedDeadline: unsigned.params.deadline.toString(),
    broadcastAllowed: false,
  }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
