# Forensic: ROLE_CONFIG_BATCH Inner Failure

## Transaction

- Hash: `0x67c2d8d5381e90cd24dc52035b04f1a7c64419a7c6ee5a45196608d61fdd3636`
- Treasury: `0x4f978c9265f9399732cecd7bdf9b3bef40b99621`
- Network: Ethereum Sepolia, chain ID `11155111`
- Transaction ID: `1`
- Operation: `ROLE_CONFIG_BATCH` create `MAKER`, max 1 wallet
- Outer sender: `0x8E25Cf33D58d091F9e8ba2AaD5c512a51B6B9Ee6`
- Outer target: `0xdb9b1e94b5b69df7e401ddbede43491141047db3`
- Outer receipt: SUCCESS
- Gas limit: `3,131,498`
- Gas used: `2,569,251`
- Effective gas price: `1,501,157,974 wei`
- Fee: `3,856,851,625,857,474 wei`
- Inner execution event: FAILED, status `6`, txId `1`, execution selector `0xb8fa7b40`
- Result bytes: empty
- Revert data: `0x`
- Signer nonce was consumed.

Etherscan: https://sepolia.etherscan.io/tx/0x67c2d8d5381e90cd24dc52035b04f1a7c64419a7c6ee5a45196608d61fdd3636

## Receipt and events

The receipt contains 6 logs. Two of the most relevant sequences are:

1. Treasury request event with status `1`, txId `1`, selector `0xb8fa7b40`, requester `0x25eFD085E3f1c293D3eAA994769795aaf53d614e`.
2. Treasury execution event with status `6`, txId `1`, selector `0xb8fa7b40`, no result hash and empty execution-result bytes.

The outer transaction is not reverted. The inner role batch is recorded as FAILED. This is consistent with the SDK's outer-success/inner-failure distinction.

## Calldata

The outer method is ERC-7710 `redeemDelegations(bytes[],bytes32[],bytes[])` targeting delegation manager `0xdb9B1e94B5b69Df7e401DDbedE43491141047dB3`.

The execution calldata contains:

- Treasury target: `0x4f978c9265f9399732cecd7bdf9b3bef40b99621`
- Inner execution selector: `0xb8fa7b40`
- Meta operation type: `ROLE_CONFIG_BATCH`, `0x40cc0376ca6b16a60a08eaa48e282d7600a51397dbd34880beb01aac0dfb72e3`
- Requester: Owner `0x25eFD085E3f1c293D3eAA994769795aaf53d614e`
- CREATE_ROLE payload contains role name `MAKER` and max wallets `1`.
- A signed Bloxchain `MetaTransaction` occupies the nested execution payload.

The raw role-batch execution selector appears twice in the outer calldata.

## Gas

- Outer gas limit: `3,131,498`
- Outer gas used: `2,569,251`
- Outer gas usage: 82.05%
- Direct inner role-batch estimate: `617,043` gas
- A 2,500,000 inner gas candidate is not zero and is ample relative to the direct estimate.
- Therefore an invalid/zero inner gas value is not supported by the available evidence.
- The outer EIP-1559 max fee and gas limit are valid enough to mine; this is not an outer out-of-gas event.

## Direct contract simulations

Read-only results:

- Direct `executeRoleConfigBatch([CREATE MAKER])` with the Treasury as caller: **success**.
- Estimated direct gas: `617,043`.
- Direct `executeRoleConfigBatch` called externally as Owner: **reverted** by `_validateExecuteBySelf`, as expected.
- Exact failed outer calldata replayed by `eth_call`: **unknown revert**.

This proves the CREATE_ROLE action payload is ABI-valid and the direct self-call can create MAKER. It does not prove the meta-transaction handler or the ERC-7710 executor accepted the payload.

## Deployed contract compatibility

- Treasury answers with protocol `1.1.0`.
- Treasury bytecode exists.
- Treasury is initialized.
- SDK 2.0.2 contains `executeRoleConfigBatch`, `roleConfigBatchRequestAndApprove`, and matching RuntimeRBAC ABI.
- Contracts package 2.0.0 contains the matching function selectors:
  - ROLE_CONFIG_BATCH: `0x40cc0376...`
  - executeRoleConfigBatch: `0xb8fa7b40`
  - roleConfigBatchRequestAndApprove meta selector: `0x1bffa11f`
- The direct action encoding matches the contract ABI.

## SDK and handler finding

The SDK and contract share a handler path for `roleConfigBatchRequestAndApprove`. The deployed transaction, however, came through Bloxchain platform ERC-7710 redemption rather than a direct `roleConfigBatchRequestAndApprove` outer call.

The SDK creates a meta-tx whose `txRecord.params.gasLimit` is the inner execution budget. The failed transaction's exact encoded shape should be decoded against the full MetaTransaction tuple, but the RPC has not exposed the nested tuple through an SDK-level API.

The strongest root-cause candidates, in priority order:

1. Bloxchain platform/ERC-7710 redeem-delegation construction does not match the SDK `roleConfigBatchRequestAndApprove` meta-transaction tuple for this Treasury protocol.
2. The execution handler's internal `executeRoleConfigBatch` call fails due to the dashboard-created meta-tx fields or nonce/delegation mode.
3. The dashboard does not register or expose Owner/Broadcaster role permissions consistently on the deployed account, despite protected wallets being assigned.

The read-only SDK permission view returns empty Owner/Broadcaster permissions, while the dashboard reports them granted. That is not definitive alone, but indicates a deployed permission/read incompatibility.

## Trace availability

The configured Alchemy RPC rejected:

- `debug_traceTransaction`: not available on Free tier
- `trace_transaction`: not available
- `debug_traceBlockByNumber`: not available

Fallback evidence used:

- Transaction receipt and logs
- Raw `eth_getTransactionByHash` calldata
- Inner status events
- SDK ABI decoding
- Viem `eth_call` exact calldata replay
- Direct role-batch self-call simulation
- Contract bytecode, protocol, owner, broadcaster, and role reads

## Existing-failure comparison

- Old Treasury `0x54935230541B2f5b026024c5c6A272C733Ed59aF`, tx `0xa48c6d95...`:
  - Outer gas `2,910,531`, gas used `2,362,313`
  - Outer success, inner status 6, empty result bytes
- Fresh Treasury `0x4f978c9265...`, tx `0x67c2d8d5...`:
  - Outer gas `3,131,498`, gas used `2,569,251`
  - Outer success, inner status 6, empty result bytes

Both deployed accounts 1.1.0 and both use the same role-batch selector and failure shape. This is not a unique deployment-account defect or an outer out-of-gas.

## Proposed corrected request

The next read-only correction to test is:

1. Use the SDK `RuntimeRBAC` method directly, not the ERC-7710 dashboard redemption path.
2. Build `roleConfigBatchExecutionParams` with a single correct CREATE_ROLE action.
3. Fetch the contract nonce and absolute deadline through the SDK.
4. Set inner `TxParams.gasLimit` to at least the direct estimate plus a tested margin; 2,500,000 is sufficient on direct simulation evidence.
5. Construct and verify `MetaTxParams` with `ROLE_CONFIG_BATCH_META_SELECTOR` and Owner `SIGN_META_REQUEST_AND_APPROVE`.
6. Sign the selective MetaTxRecord only after a successful direct simulation and exact handler simulation.
7. Submit only through `roleConfigBatchRequestAndApprove` as the Broadcaster with a gas estimate and then assert inner status.

No corrected transaction is broadcast here.

## Sponsor support request

Subject: Fresh Sepolia Treasury ROLE_CONFIG_BATCH inner failures through ERC-7710 dashboard redemption

Evidence:

- Fresh Treasury: `0x4f978c9265f9399732cecd7bdf9b3bef40b99621`
- Failed outer tx: `0x67c2d8d5381e90cd24dc52035b04f1a7c64419a7c6ee5a45196608d61fdd3636`
- Inner tx ID: `1`
- Inner selector: `0xb8fa7b40`
- Inner status: `6`
- Result: empty bytes `0x`
- Outer receipt: success
- Repeated on a prior Treasury with the same shape.
- Direct SDK CREATE_ROLE self-call encoding simulates; direct external call correctly rejects as expected.

Please provide:

- The intended ERC-7710 delegation-to-role-batch calldata format for protocol 1.1.0.
- The exact inner/outer gas fields required for `ROLE_CONFIG_BATCH`.
- Whether the platform redemption route intentionally supports this operation.
- A known successful role-batch transaction on Sepolia.
- SDK/dashboard version compatibility guidance.
- Confirmation of the exact revert if the inner call can be surfaced.
