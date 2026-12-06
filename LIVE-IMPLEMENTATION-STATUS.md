# Live Implementation Status

Audit date: 2026-12-06

## Executive status

Four Eyes has a verified local application workflow, persistent SQLite data, deterministic Maker/Checker controls, and a live Sepolia read integration. It does not yet satisfy real live-payment acceptance: the current old Treasury has no Maker or Checker keys/roles configured, zero ETH, and no verified independent role permissions. No state-changing transaction was broadcast during this audit.

| Feature | Classification | Verification performed | Result | Remaining blocker |
|---|---|---|---|---|
| Frontend architecture | VERIFIED LIVE | Production build and local browser API check | React UI is built and served at `/` | None |
| Existing UI/CSS/layout | VERIFIED LIVE | Git diff inspected; no CSS/UI content edits in this audit | Preserved | None |
| Backend API and loopback security | VERIFIED LIVE | 13 tests; cross-origin mutation probe | API responds locally and rejects cross-origin mutations | Optional stronger auth remains |
| SQLite persistence | VERIFIED LIVE | Tests, schema inspection | Invoice, vendor, proposal, verdict, evidence, lifecycle, submission schemas persist | Lifecycle/vendor schemas need startup initialization |
| Vendor registry | IMPLEMENTED BUT NOT VERIFIED LIVE | Unit tests and `/api/vendors` | Four seeded vendors returned; address/limit/status operations implemented | UI may not expose all vendor administration controls |
| Invoice batch fixtures | VERIFIED LOCAL | Full `npm run batch` run | 20 seeded invoices processed; 5/5 planted bad caught; 14 passed, 6 refused; one clean duplicate/refusal is expected from LP-3301 fixture reuse | Live on-chain execution remains blocked |
| Text invoice parser | VERIFIED LOCAL | Unit tests | Exact cents and safe address parsing | Model optional and may be unavailable |
| Maker extraction/proposal | VERIFIED LOCAL | Unit tests and source/API inspection | Proposal fields persist and submission lock exists | Maker role absent from live account |
| Checker deterministic checks | VERIFIED LOCAL | Unit tests | Recipient, PO, duplicate, amount and look-alike checks implemented | Vendor payment-limit check must be applied explicitly |
| Independent identities | BLOCKED LIVE | Live state read | App rejects shared/privileged identities, but keys are unset | Configure separate Maker/Checker identities |
| Maker on-chain role | BLOCKED LIVE | `npm run state` | No Maker role/address configured | Owner/Bloxchain governance required |
| Checker on-chain role | BLOCKED LIVE | `npm run state` | No Checker role/address configured | Owner/Bloxchain governance required |
| Treasury balance | FAILED LIVE | Live `npm run state`; `0 ETH` | Cannot fund or settle payments | Explicit funding approval required |
| Existing Treasury | BLOCKED | Live reads: protocol 1.1.0, 86,400 sec, owner/recovery/broadcaster read | Account answers on Sepolia but configuration is incomplete and prior inner operations failed | Recover or deploy V2 only after approved preflight |
| Maker request posting | BLOCKED LIVE | SDK code inspection and live preflight | No transaction sent | Role grants, gas-funded Maker, funded Treasury |
| Checker signature | BLOCKED LIVE | SDK code inspection | Signature method exists; no live key | Independent Checker key and role |
| Broadcaster execution | BLOCKED LIVE | SDK code inspection and live state | Timelock path exists; no live authority ready | Verified Broadcaster, signed approval, elapsed timelock |
| Real settlement | BLOCKED LIVE | Live state | No real transaction hash or recipient receipt | Requires all preceding milestones |
| Inner-outcome verification | IMPLEMENTED BUT NOT VERIFIED LIVE | SDK source inspection | Code verifies receipts and inner outcomes where a transaction is available | No successful live execution to verify |
| Transaction history | IMPLEMENTED LOCAL | API and UI inspection | Persistence and evidence tables exist | Real successful execution absent |
| Etherscan evidence | BLOCKED LIVE | No successful live payment transaction | Address link is known but no payment hash exists | Live settlement required |
| Demo recording | PARTIALLY IMPLEMENTED | Playwright and Chrome installed | Recording script and narration exist; recording script needs strict locator fixes | Re-run after locator and live readiness updates |

## Verified live facts

- Network: Ethereum Sepolia, chain ID `11155111`.
- Treasury: `0x54935230541B2f5b026024c5c6A272C733Ed59aF`.
- Owner: `0x25eFD085E3f1c293D3eAA994769795aaf53d614e`.
- Broadcaster: `0x8E25Cf33D58d091F9e8ba2AaD5c512a51B6B9Ee6`.
- Recovery: `0xa0A23b78A1C91022a93aD72426b80521Ee14a12B`.
- Protocol: `1.1.0`.
- Timelock: `86400` seconds.
- Treasury balance: `0 wei`.
- Pending transactions: none reported.
- Maker private key environment: not set.
- Checker private key environment: not set.
- SDK: `@bloxchain/sdk` `2.0.2`; contracts: `@bloxchain/contracts` `2.0.0`; Viem `2.58.10`.

## Known blockchain blocker

The preserved old Treasury cannot yet be used for a live payment. Prior inner-execution failures include role configuration transaction `0xa48c6d95bb0e60d31674bb23d052ae55a0a93d6a0d74651cef39439cbb2d9c5d` and native-transfer configuration transaction `0x676b24dcc2151a6e7f945b413eb83e77aa458d1da6acc0dd92ee19e125ecfd91`. No retry or role/configuration transaction will be broadcast without explicit approval.

## Security classification

- On-chain role separation is not yet verified.
- Native ETH recipient allowlisting is not claimed on-chain and is not implemented by the installed native-transfer execution path.
- The application enforces deterministic Checker rules at the application level.
- Private keys and secrets are not displayed or included in source/status files.
