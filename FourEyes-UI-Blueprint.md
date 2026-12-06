# Four Eyes — Exact UI implementation blueprint

## Design contract
Use the existing neobrutalist design from `web/src/styles/base.css` in the supplied source archive. Preserve the latest local design if it has changed. Existing tokens: ink #111111, background #ece8ff, card #ffffff, muted #55516b, Maker #ffd23f, Checker #ff7aa8, human #62c6ff, account #56e39f, error #ff5a4f, warning #ffa24a, grey #dcd8ea. Borders 3px, radius 14px, hard shadows 5px 5px (small 3px, large 8px). Archivo headings, Space Grotesk body, JetBrains Mono addresses. Preserve dotted background, logo, eye animations, Rive/Lottie and existing components. Reuse Hero, TopBar, Actors, Stats, Board, Detail, Panels, Setup, Alerts, AddInvoiceDialog, Toasts and fx components where appropriate. Do not import a new UI theme.

## Shared desktop shell
```text
┌─────────────────────────────────────────────────────────────────────┐
│ FOUR EYES logo                 Sepolia | Wallet | Refresh chain     │
├─────────────────┬───────────────────────────────────────────────────┤
│ WORKSPACE       │ Breadcrumb                                        │
│ Overview        │ PAGE TITLE                       Primary action   │
│ Treasury        │ Subtitle                                          │
│ Vendors         │                                                   │
│ Invoices        │ Page-specific cards / tables / details             │
│ OPERATIONS      │                                                   │
│ Agent Desk      │                                                   │
│ Approvals       │                                                   │
│ Transactions    │                                                   │
│ MONITORING      │                                                   │
│ Security        │                                                   │
│ Audit History   │                                                   │
│ Wallet status   │                                                   │
└─────────────────┴───────────────────────────────────────────────────┘
```
Use a roughly 230px sidebar and flexible content; collapse on mobile. Keep current header and component styles. Active route uses existing accent treatment. All counters are computed. All layouts below are specifications, not actual transaction evidence.

## 01 Landing — `/`
```text
[Logo]                 How it works | Security | Launch App
                 [Existing animated eyes / Hero]
                 TWO AGENTS. ONE DECISION.
                        ZERO BLIND TRUST.
                 [Launch Four Eyes] [How it works]
[Problem: blind trust] [Solution: independent checks] [Bloxchain]
[Invoice] → [Maker] → [Checker] → [Authorization]
                       [Launch Four Eyes]
```
Reuse Hero, Eye, FlowBeam, Marquee. Launch routes to dashboard. Preserve existing landing design if already implemented.

## 02 Overview — `/dashboard`
```text
OVERVIEW                              [Upload invoice] [Treasury]
[Treasury ETH] [Total invoices] [Awaiting authorization] [Paid]
[Rejected] [Blocked requested value by currency]
[Maker: yellow] [Checker: pink] [Broadcaster: green]
[Invoice activity chart]          [Approval / rejection breakdown]
Recent activity: time | invoice | event | status | View
[Manage vendors] [Batch upload] [View security]
```
Reuse Stats, Actors, Board, NumberTicker. Metrics from database and RPC; unknown values show unavailable, not zero. Paid only after settlement verification.

## 03 Treasury — `/treasury`
```text
TREASURY                              [Connect wallet] [Refresh]
[Bloxchain smart account]             [Actual ETH balance]
[Address + copy + explorer]          [Network / protocol / timelock]
[Owner] [Maker] [Checker] [Broadcaster] [Recovery]
Each role: intended address | actual membership | permissions
POLICIES
Operation | Request role | Approval role | Submit role | Status
[View Bloxchain workspace] [Fund treasury if authorized]
[Actual pending requests and recent execution outcomes]
```
Reuse Setup and Panels. Current known treasury 0x4F978c9265f9399732cECd7Bdf9b3BEf40b99621; read configuration instead of hardcoding. Genuine MetaMask only. Missing roles visibly unconfigured. Never auto-spend gas.

## 04 Vendors — `/vendors`
```text
VENDORS                                      [+ Add vendor]
[Registered] [Active] [Purchase orders]
[Search vendor or address] [Status filter]
Vendor | ID | Registered wallet | PO | Limit/currency | Status | View
[Selected vendor detail drawer]
Identity | Trusted recipient | Authorized purchase orders
[Edit vendor] [Add PO] [View invoices] [Upload invoice]
```
Detail `/vendors/:id`. Forms validate address, currency and limits. Save to database. Audit sensitive edits. Checker uses registry, not invoice as authority.

## 05 Invoices — `/invoices`
```text
INVOICES                         [Upload PDF] [Batch upload]
[Drop PDF here / Browse]          [Selected file / upload progress]
[PDF preview]                    [Extracted fields]
                                 ID, vendor, PO, amount, currency,
                                 recipient, date, extraction warnings
                                 [Process invoice]
[All] [Pending] [Approved] [Rejected] [Paid] [Failed]
Invoice | Vendor | Amount | Date | Validation | Authorization | Payment
```
Reuse AddInvoiceDialog, Board, Detail, SlidingTabs. Actual PDF parsing. Missing fields require review. Process routes to `/agents/:invoiceId`. Batch detail `/invoices/batch/:id` shows file-by-file progress and computed results. Invoice detail `/invoices/:id` shows document, decisions and audit.

## 06 Agent Desk — `/agents` and `/agents/:invoiceId`
```text
AGENT DESK                              Invoice CC-0458 | Stage
[Invoice summary: vendor / PO / amount / recipient]
┌─────────────────────────┐     ┌─────────────────────────┐
│ MAKER (yellow)          │     │ CHECKER (pink)          │
│ Existing eye animation  │     │ Existing eye animation  │
│ Read extracted data     │     │ Verify vendor           │
│ Identify vendor         │ ──► │ Compare recipient       │
│ Extract amount / PO     │     │ Check PO / amount       │
│ Build proposal          │     │ Check duplicate         │
│ Proposal ID / payload   │     │ Decision / evidence     │
└─────────────────────────┘     └─────────────────────────┘
[Actual event timeline: timestamp | actor | event]
[Approved — awaiting authorization] OR [Rejected — reason]
[Continue to authorization] OR [View security report]
```
Reuse Actors, FlowBeam, Eye, Meter, Detail. Status icons and animation follow real backend events; no scripted fake processing. Checker compares independent registry and immutable proposal. Rejected requests never enter execution queue.

## 07 Approvals — `/approvals`
```text
APPROVALS                         [Refresh authorization]
[Awaiting authorization] [Ready] [Failed]
Proposal | Invoice | Vendor | Amount | Checker | Chain status | View
[Selected proposal: exact recipient / amount / currency / network]
[Maker proposal] → [Checker decision] → [Bloxchain authorization]
→ [Required signatures] → [Timelock if required] → [Submit]
[Actual missing requirements / error]
[Request authorization] [Sign if permitted] [Submit if authorized]
```
Detail `/approvals/:id`. Actual policy determines available actions. Distinguish application approval from on-chain authorization. Disable execution until verified; no direct-transfer bypass.

## 08 Transactions — `/transactions`
```text
TRANSACTIONS                                [Refresh chain]
[Submitted] [Verified settlements] [Failed]
Hash | Invoice | Amount | Recipient | Outer receipt | Inner result | View
[Transaction details]
Hash / block / sender / treasury / gas / internal operation ID
Outer receipt: actual value     Internal execution: actual value
Settlement: verified / unverified / failed
[View Etherscan] [View invoice] [View audit]
```
Detail `/transactions/:id`. Real hashes only. A successful outer receipt with failed inner execution is not a paid invoice. Empty state if no submissions.

## 09 Security — `/security`
```text
SECURITY CENTER                              [Process another invoice]
[Rejected] [Blocked requests] [Blocked requested value by currency]
[Recipient mismatch] [Duplicate] [Inflated amount] [Unknown vendor]
[Look-alike address] [Unauthorized execution]
Alert | Invoice | Category | Severity | Amount | Time | View
[Security report CC-0461]
[Expected registered wallet]     [Observed invoice wallet]
[Exact mismatch highlighted]     [Failed rule and evidence]
[PAYMENT BLOCKED — actual rejection]
[View original PDF] [View agent decision] [View audit]
```
Reuse Alerts and Detail. Error red, not Checker pink for failures. Counts and reasons derived from actual validation. Detail `/security/:id`.

## 10 Audit History — `/audit`
```text
AUDIT HISTORY
[Date range] [Invoice] [Vendor] [Actor] [Event type] [Search]
Time | Actor | Event | Invoice | Outcome | View
[Selected invoice timeline]
Received → Parsed → Maker proposal → Checker decision
→ Authorization attempt → Actual execution outcome
[Evidence / original invoice / proposal / transaction link]
[Return to overview]
```
Persist actual events, including failed operations. Do not claim local SQLite audit records are blockchain immutable.

## Shared states and safety
Separate validation, authorization and execution states. Received → Parsed → Maker proposed → Checker validating → Approved or Rejected. Approved → Awaiting authorization → Authorized → Submitted → Verified settlement or Failed. Rejected → Security report → Unpaid. Use genuine test PDFs and actual processing; no fake balances, MetaMask, explorer pages or blockchain confirmations. Existing archive includes a Simulation label in TopBar; replace fallback simulation in the live website with honest unavailable/blocked states. Existing custom-role failure remains unresolved.
