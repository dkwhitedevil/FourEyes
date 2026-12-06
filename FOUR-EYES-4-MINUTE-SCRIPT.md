# Four Eyes — Final 4-Minute Video Script

**Target:** 4:00
**Format:** 1920×1080 screen recording
**Start URL:** `http://localhost:4004/#/landing`

## 0:00–0:15 — Landing

**On screen:** Landing page.

**Narration:**
> Four Eyes protects company payments using two independent AI agents. The Maker proposes a payment. The Checker verifies it. No blind trust. No single agent controls the money.

**Action:** Click **Launch Four Eyes**.

## 0:15–0:35 — Overview

**On screen:** Overview dashboard.

**Narration:**
> This is the connected financial operations workspace. The dashboard shows treasury status, invoice volume, approvals, blocked payments, prevented value, and agent activity.

**Action:** Point to the Maker, Checker, and Bloxchain account cards.

## 0:35–1:05 — Treasury

**On screen:** Treasury setup.

**Narration:**
> Treasury Management connects the app to the Bloxchain governed account on Ethereum Sepolia. Here we inspect the live account address, owner, broadcaster, recovery address, timelock, protocol, balance, and permissions.

**Action:** Show Treasury address, MetaMask connection state, and role setup section. Do not claim Maker or Checker roles are active unless the live read confirms it.

## 1:05–1:25 — Vendor Registry

**On screen:** Trusted Vendors.

**Narration:**
> The trusted vendor registry is independent of the invoice document. It contains the registered vendor wallet and purchase-order records that the Checker uses as source of truth.

**Action:** Show a registered vendor and the **Process Invoice** button.

## 1:25–1:55 — Invoice Upload and Extraction

**On screen:** Invoice Management.

**Narration:**
> We upload the real PDF `03-CC-0458.pdf`. The backend stores and extracts the supplier, invoice number, purchase order, amount, recipient wallet, and document data.

**Action:** Select the PDF, upload it, wait for extraction, and navigate to the Agent Desk.

## 1:55–2:25 — Maker and Checker

**On screen:** Agent Desk.

**Narration:**
> The Maker reads the invoice and generates a structured payment proposal. It does not approve or authorize execution.

**Pause:** 2 seconds.

**Narration:**
> The Checker independently retrieves trusted vendor and purchase-order records. It compares the recipient wallet, amount, purchase order, duplicate status, and proposal integrity.

**Action:** Open the verification checklist or selected invoice details.

## 2:25–2:45 — Payment Authorization

**On screen:** Approvals.

**Narration:**
> When the verification passes, the application records an approved result and shows the separate authorization lifecycle. Real execution remains blocked until the correct Bloxchain roles, signatures, permission grants, and timelock conditions are verified.

**Action:** Show the approved invoice, proposal, and next authorization step.

## 2:45–3:10 — Fraudulent Invoice

**On screen:** Invoice Management, then upload `16-CC-0461.pdf`.

**Narration:**
> Next we test an invoice with a manipulated recipient. The Maker can create a proposal, but the Checker compares the requested wallet against the independently registered vendor wallet.

**Action:** Upload and process the PDF. Return to the Agent Desk.

## 3:10–3:32 — Independent Rejection

**On screen:** Agent Desk.

**Narration:**
> The wallets do not match. The Checker rejects the payment and identifies the recipient mismatch. Authorization is not granted, no funds are submitted, and the rejection remains recorded for audit.

**Action:** Show the failed wallet check, rejection reason, and invoice status.

## 3:32–3:48 — Batch and Audit

**On screen:** Invoice Management batch upload, then Audit History.

**Narration:**
> Batch processing applies the same Maker–Checker workflow to multiple documents. Audit History displays only events that the backend actually recorded, including upload, extraction, proposal, verification, and rejection outcomes.

**Action:** Show batch or selected sample processing, then open the latest audit event.

## 3:48–4:00 — Final Overview

**On screen:** Overview Dashboard.

**Narration:**
> Four Eyes. Two Agents. One Decision. Zero Blind Trust.

**Action:** Hold the updated dashboard for 3 seconds.

## Recording Rules

- Use only live values, real PDF extraction, and actual backend responses.
- Do not claim a successful blockchain payment unless a transaction is confirmed on-chain.
- Do not automate or claim user wallet signatures without explicit MetaMask approval.
- If a role, balance, or permission is missing, show it as pending or unavailable.
- Visible final sequence: Landing → Overview → Treasury → Vendors → Invoices → Agent Desk → Approvals → Fraud Invoice → Agent Desk → Audit → Overview.
