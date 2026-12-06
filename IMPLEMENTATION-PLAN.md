# Four Eyes Implementation Plan

## Existing working functionality
- Express 5 and better-sqlite3 backend on loopback port 4004.
- React 18/Vite dashboard plus classic dashboard fallback.
- Seeded 20 invoices, 4 vendors, 12 purchase orders.
- Maker text/model extraction and proposal persistence.
- Independent Checker SQL and wallet validation rules.
- SQLite proposal, verdict, evidence, vendor, lifecycle, and audit persistence.
- PDF upload and batch upload routes with in-memory parsing.
- MetaMask/Bloxchain Treasury setup component.
- Sepolia chain state, role reads, preflight, request, signing, refresh, and refusal-test paths.
- Existing GSAP, Motion, AutoAnimate, Lottie, and Rive design engine integrations.

## Design system
- Preserve neobrutalist flat colors: `--ink`, `--bg`, `--card`, `--maker`, `--checker`, `--person`, `--account`, `--red`, `--orange`, `--grey`.
- Preserve thick 3px borders, 10–14px radii, hard offset shadows, no surface gradients/blurs.
- Preserve existing fonts and components: TopBar, Board, Detail, Panels, Setup, dialogs, badges, buttons, tables, panels, timeline, and toast system.
- Add only variants using existing CSS variables and component classes.

## Missing or incomplete functionality
- A real application sidebar and route-specific application shell.
- Distinct Overview, Vendors, Invoices, Agent, Approvals, Transactions, Security, and Audit content with detail routes.
- Dashboard metrics derived directly from persisted backend data.
- Vendor category/currency/Purchase-order UI completeness.
- Shared processing/authorization/execution state exposure and valid transition enforcement.
- Agent event persistence and efficient refresh/polling.
- Complete batch result summary UI and isolated test workflow.
- Screenshot and Chrome E2E verification artifacts.
- Final demo scripts and honest blockchain status report.

## Required backend changes
- Add a live dashboard summary endpoint.
- Add route detail/lifecycle APIs to existing endpoints.
- Extend lifecycle states to match processing, authorization, and execution separation.
- Add vendor and purchase-order audit coverage for edits and creation.
- Keep uploaded invoice data untrusted and never let document instructions alter agent decisions.
- Preserve outer receipt/internal execution separation for settlements.

## Required frontend changes
- Convert navigation to a left application sidebar without replacing the existing visual identity.
- Preserve the landing page and add route-compatible landing navigation.
- Add actual route/detail hash handling for `/:id`, `/:invoiceId`, and batch detail routes.
- Reuse Board, Detail, Panels, Setup, and existing cards for all operation pages.
- Add live dashboard cards, recent activity, and quick actions.
- Add PDF upload/batch controls and invoice preview to Invoices.
- Add separate approvals, transaction, security, and audit views.

## Blockchain status
- Live Sepolia account: `0x4F978c9265f9399732cECd7Bdf9b3BEf40b99621` (read from application configuration).
- Existing forensic evidence records a successful outer receipt but failed inner ROLE_CONFIG_BATCH execution.
- Execution and role settlement remain blocked until the SDK/account authorization path is verified.
- No bypass direct-transfer or fabricated transaction behavior is permitted.

## Testing strategy
- Backend typecheck, frontend typecheck, build, and existing tests.
- API smoke tests for state, desk, lifecycle, audit, vendor, upload, and batch routes.
- Single PDF upload of `03-CC-0458.pdf` and fraud PDF `16-CC-0461.pdf`.
- Chrome navigation, route, viewport, console, overflow, and screenshot checks.
- No blockchain broadcast without explicit approval.

## Delivery sequence
1. Audit and preserve existing work.
2. Extend route shell and shared state.
3. Improve invoice/vendor/backend data endpoints.
4. Test and capture screenshots.
5. Document demo and blockchain blockers.
