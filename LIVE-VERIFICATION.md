# Live Verification

Audit date: 2026-12-06

## Verified application facts

- Application URL: `http://localhost:4004`
- Network: Ethereum Sepolia
- Chain ID: `11155111`
- Treasury: `0x54935230541B2f5b026024c5c6A272C733Ed59aF`
- Etherscan: https://sepolia.etherscan.io/address/0x54935230541B2f5b026024c5c6A272C733Ed59aF
- Bloxchain SDK: `@bloxchain/sdk 2.0.2`
- Contracts: `@bloxchain/contracts 2.0.0`
- Viem: `2.58.10`
- Protocol: `1.1.0`
- Owner: `0x25eFD085E3f1c293D3eAA994769795aaf53d614e`
- Broadcaster: `0x8E25Cf33D58d091F9e8ba2AaD5c512a51B6B9Ee6`
- Recovery: `0xa0A23b78A1C91022a93aD72426b80521Ee14a12B`
- Timelock: `86400` seconds
- Treasury balance: `0 ETH`
- Pending account requests: none reported

## Verified local workflow

- Automated tests: `13/13` passed.
- Backend typecheck: passed.
- Frontend typecheck: passed.
- Production build: passed.
- Batch classification: 20 invoices processed locally.
- Planted bad invoices caught: `5/5`.
- Bad invoices passed: `0`.
- Passed locally: `14`.
- Refused locally: `6`.
- Good invoices incorrectly refused: `1` (`LP-3301`, because the original seeded invoice and the planted duplicate share the same number).
- Requests posted on-chain: `0`.
- Approvals signed: `0`.
- Settled on-chain: `0`.

## Live role configuration

- Maker private-key environment: configured; public address `0x7A82565951DC384e2b2274D540d8B717a142e804`; live wallet balance `0.096868734744857334 ETH`.
- Checker private-key environment: configured; public address `0x9ff5996EDa68835A21a00c6c293ebAe4564dCC09`; live wallet balance `0.096868745275239443 ETH`.
- Maker role and wallet membership: no role returned; not verified on Treasury V2.
- Checker role and wallet membership: no role returned; not verified on Treasury V2.
- Independent on-chain authorization: not verified.
- Broadcaster execution readiness: not verified.

## Real transaction evidence

- Treasury V2 deployment: `0x3d5f46a4b5d7453905d16d7929facd1bcfb3f1984780868056979b7e5cbdee79`
- Treasury V2 address: `0xdD65Bb349D9c9EBe17bc4fCbbc571D81d0b2A64B`
- Treasury deployment Etherscan: https://sepolia.etherscan.io/tx/0x3d5f46a4b5d7453905d16d7929facd1bcfb3f1984780868056979b7e5cbdee79
- Maker role creation attempt: `0x29d248c578217ef0bce816f20a3b425bed0eb1aa41fd07fd733b8904b8909394`
- Maker role attempt Etherscan: https://sepolia.etherscan.io/tx/0x29d248c578217ef0bce816f20a3b425bed0eb1aa41fd07fd733b8904b8909394
- Outer receipt status: SUCCESS
- Inner role-execution status: FAILED; the SDK reported caught inner revert `revert data 0x`
- No successful Maker role, no successful Checker role, no real invoice payment, and no live settlement is claimed.

## Security verification

- Cross-origin state-changing requests: blocked.
- Local loopback host enforcement: verified.
- Duplicate request submission lock: tested.
- Shared/privileged Maker and Checker identities: rejected.
- Recipient and amount exact-match checks: implemented and tested.
- Duplicate invoice checks: implemented and tested.
- Vendor limit checks: implemented and included in the latest batch run.
- Database reset guard: implemented and tested.
- Native-transfer destination allowlisting: not verified on-chain and not claimed.

## Known limitations

- The old Treasury is zero-funded and key/role configuration is incomplete.
- The previous role/native-transfer inner failures remain unresolved.
- The application may display live Sepolia state, but real payment execution is blocked until deployment/recovery is resolved and the exact permissions are verified.
- The UI is the existing React UI; no CSS, layout, typography, or component redesign was performed.
