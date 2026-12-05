# Feedback for Bloxchain

Project: Four Eyes, a maker-checker payments desk for AI agents.
Packages: `@bloxchain/sdk` 2.0.2, `@bloxchain/contracts` 2.0.0. Network: Sepolia.

> Before submitting: delete this note, confirm every item below against your
> own experience, remove any you could not reproduce, and add what you hit
> while deploying and operating the account. Judges read this file.

## What worked well

- The three execution paths map cleanly onto a separation of duties. Leaving "One signature" empty is an easy, visible way to guarantee no wallet can request and approve alone.
- `TransactionOptions.simulationMode: 'skip'` made it possible to send a transaction that is expected to revert, so a refusal can be shown on an explorer.
- `metaTxDeadlineFor` and the warning about durations versus absolute timestamps prevented an expired-at-birth signature.
- The "For AI agents" page and its prompt blocks were directly usable as context for a coding assistant.
- _add yours_

## Where the docs and the code disagree

1. **Native transfer recipients.** The "Team treasury" and "Your first governed request" guides say a transfer can only go to an address on the Allowed recipients list and that the on-chain policy refuses others. The contract source says native-transfer destinations are not whitelist-gated (`_validateTargetWhitelist` returns early for `NATIVE_TRANSFER_SELECTOR`), and "For AI agents" says a native transfer may name any non-zero payee. For anyone designing a payee control this is the most important fact to get right, and the guides currently suggest protection that the chain does not give.
2. **Native transfer selector.** The SDK's `GuardController.executeWithTimeLock` doc comment says to pass `0x00000000` for a simple ETH transfer. The Solidity doc comment and the contract use `NATIVE_TRANSFER_SELECTOR`.
3. **Minimum time lock.** "Team treasury" says a 1-hour time lock is fine for a test. The quickstart and the repository README say the official factory accepts 1 to 90 days.
4. **Which networks the Platform supports.** "Supported networks" says the Platform runs on Sepolia only. The repository README lists ten mainnets and six testnets for the protocol, and the quickstart refers to "the other supported networks". It was not clear whether the Platform can operate an account on Base Sepolia.
5. **SDK README, meta-transactions.** The sample calls `createMetaTxParams(handlerContract, handlerSelector, deadline, maxGasPrice, signer)`. The real signature also takes the `action`.
6. **Releases page.** It names `@bloxchain/contracts` 1.2.0 as the package carrying the address catalog, while 2.0.0 is current.

## What was hard

- **Signed files from code.** There is no SDK helper that writes a `.bloxmeta.json`. The format is documented, but the `payload` is shown as "...", so the exact field layout had to be inferred. A `toPortableSignedFile(metaTx, context)` export, or one complete example file in the docs, would remove the guesswork.
- **Finding the request id.** After `executeWithTimeLock`, it was not obvious whether `txIdFromReceipt` returns the id for a request-only transaction. We fall back to scanning pending requests.
- **Role-gated reads.** `getWalletRoles`, `getPendingTransactions` and others need a `readAs` address that holds a role. This is documented in the type comments but easy to miss; the failure looks like a permission error on a read.
- _add yours: deploy gas, faucets, the role and gate setup in the Platform_

## Requests

1. An amount cap and a payee allowlist for native transfers that the account itself enforces. Several teams wrote a separate policy contract for this.
2. A signed-file writer in the SDK, and a "validate file" function that mirrors the Platform's import checks.
3. A testnet factory option with a short time lock that is still on the official path, so a review-then-approve flow can be shown end to end inside a hackathon.
4. In the Platform, a visible warning when one address holds both a requesting role and an approving role on the same action.
5. _add yours_
