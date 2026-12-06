# Bloxchain Support Report

Project: Four Eyes
Network: Ethereum Sepolia (chain ID 11155111)
Installed packages: `@bloxchain/sdk` 2.0.2, `@bloxchain/contracts` 2.0.0, `viem` 2.58.10

No private keys, seed phrases, RPC URLs, or credentials are included. No transaction was submitted during this investigation.

## Existing Treasury Configuration Failures

Account: `0x54935230541B2f5b026024c5c6A272C733Ed59aF`

Two earlier configuration transactions returned successful outer receipts but failed inner execution with empty revert data:

| Operation | Transaction | Outer status | Gas used | Transaction gas limit |
|---|---|---:|---:|---:|
| CREATE_ROLE | `0xa48c6d95bb0e60d31674bb23d052ae55a0a93d6a0d74651cef39439cbb2d9c5d` | success | 2,362,313 | 2,910,531 |
| Native-transfer permission configuration | `0x676b24dcc2151a6e7f945b413eb83e77aa458d1da6acc0dd92ee19e125ecfd91` | success | 2,807,724 | 3,383,562 |

The account currently reports only `OWNER_ROLE`, `BROADCASTER_ROLE`, and `RECOVERY_ROLE`; `MAKER` is absent. Both role read methods require an authorized `from` address. Reads with the Owner address succeeded; direct reads without an authorized caller reverted.

The CREATE_ROLE payload was `(string roleName, uint256 maxWallets)`, its enum value was 0, and ADD_WALLET is 2. Installed source shows CREATE_ROLE dispatches to `_createRole` and checks nonempty name, positive capacity, role limit, and duplicate hash. The attempted values `MAKER` and `1` satisfy those visible checks. The SDK wrapper exposes `roleConfigBatchRequestAndApprove(metaTx, options)`; contract documentation describes Owner authorization and Broadcaster execution.

Receipt gas usage is below each outer transaction's declared gas limit, so the transactions did not exhaust their top-level gas limit. This does not rule out an insufficient inner execution gas limit or another inner validation failure. The configured Sepolia RPC returned `JSON is not a valid request object` for both `debug_traceCall` and `debug_traceTransaction`, so inner traces and revert data could not be obtained.

## Fresh BasicAccount Mint Preflight

The installed official address catalog resolves the Sepolia BasicFactory to `0xd0B7fb73518a6F02A06213c909EcB9F410C48Da8` and BasicAccount implementation to `0xcD82b509a099B69e612eBC8c20bBe9f900b17402`. Factory code and implementation code are present, and the Factory's pinned implementation matches the catalog.

A read-only strict simulation of `cloneBlox(Owner, Broadcaster, Recovery, 86400)` succeeded. The estimate was 77,348,480 gas. At that check, the SDK's Sepolia-specific send envelope was 100,000,000 gas and the latest block limit was 200,000,000 gas. The generic SDK `MAX_TX_GAS` constant is 16,777,216, while the official address catalog describes a Sepolia raised-transaction-gas override (`sendWithGasLimit: 100000000`). The BasicFactory Solidity comments still mention the generic 16,777,216 cap. Please confirm the effective Sepolia per-transaction cap for the current network upgrade and whether the source comments are stale.

An earlier preflight against the same Factory returned `OperationFailed()` during initialization estimation, while a later strict simulation and estimate succeeded. The Factory implementation wraps any failed clone `initialize(...)` call as `OperationFailed()`, discarding the underlying reason. The latest strict preflight passed, but trace methods are unavailable through the configured RPC.

## Questions

1. Can you provide or decode the inner execution failure for the two historical transactions, including whether the cause was inner gas exhaustion, signer/nonce/signature validation, a missing role gate, or a permission/schema mismatch?
2. What is the effective maximum gas limit for a single Sepolia transaction at the current network fork? Is the SDK's catalog value of 100,000,000 authoritative despite the generic source comments and `MAX_TX_GAS` constant?
3. Is there a supported RPC or SDK diagnostic path to trace a clone's nested `initialize(...)` revert and preserve its original revert data instead of returning only `OperationFailed()`?

## Security Note

The installed EngineBlox source explicitly bypasses target-whitelist enforcement for `NATIVE_TRANSFER`; recipient allowlisting must not be described as on-chain enforcement for native transfers.
