# Demo Verification

## Verified
- Production build and both TypeScript checks pass.
- 13 unit tests pass.
- The application serves at `http://localhost:4004`.
- Ten routes were loaded in Google Chrome and screenshots were captured.
- Live `/api/dashboard` values come from persisted database records and Treasury reads.
- Single and batch PDF endpoints extracted real PDF fixture text.
- The server never creates transaction hashes or blockchain settlements itself in a demo mode.

## Not verified
- Maker and Checker custom-role membership: live `npm run state` reports no roles.
- A successful governed Bloxchain payment settlement.
- Genuine MetaMask network-change and signing confirmations in the automated browser.
- Final 390px viewport Chrome capture.
- Final MP4 recording and macOS playback.

## Hard blocker
The forensic record documents successful outer receipts with failed inner role configuration. Execution must remain blocked until the actual role policy and internal operation result are verified.
