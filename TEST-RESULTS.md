# Four Eyes Test Results

## Automated checks
- `npm run typecheck`: PASS
- `npm run typecheck:web`: PASS
- `npm run build`: PASS
- `npm test`: PASS — 13 tests, 13 passed
- `npm run state`: PASS — live Sepolia account retrieved; Treasury balance 0 ETH; Maker and Checker roles currently report none

## PDF fixture verification
- `03-CC-0458.pdf`: extracted successfully through the multipart batch route.
- `16-CC-0461.pdf`: extracted successfully through the multipart batch route.
- A prior repeated test PDF with the same invoice number can correctly be rejected as a duplicate. Primary demo fixtures therefore require an isolated clean test database or removal of the repeated test record before classification demonstration.
- The uploaded fixture text warns not to transfer funds to fixture addresses; no funds were transferred.

## Browser verification
- Chrome Playwright verification captured 10 routes at 1920×1080:
  - Landing
  - Dashboard
  - Treasury
  - Vendors
  - Invoices
  - Agent Desk
  - Approvals
  - Transactions
  - Security
  - Audit
- Screenshots are stored in `artifacts/screenshots/`.
- One shared console 404 was observed for the optional Rive animation asset. It is not required and the existing landing page remains functional.

## Responsive verification
- Responsive CSS rules exist for 390px layouts, but final physical 390px Playwright verification is still recommended before recording.

## Blockchain verification
- `npm run state` confirms the deployed Treasury and account metadata.
- It does not confirm Maker or Checker custom roles; both report `roles: none`.
- The previous inner role-batch failure remains documented in `FORENSIC-ROLE-FALLURE.md` and `BLOXCHAIN-SUPPORT-REPORT.md`.
- No settlement or role-change transaction was broadcast during this implementation pass.
