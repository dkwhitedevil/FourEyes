# Four Eyes — 4-Minute Product Video Script

**Target:** 4:00
**Format:** 1920×1080 screen recording
**Start URL:** `http://localhost:4004/#/landing`

## Narration and Screen Sequence

### 0:00–0:18 — Landing

**On screen:** Four Eyes landing page.

**Narration:**
> Payments controlled by artificial agents need more than a single smart command. Four Eyes applies independent oversight to every financial request. Two agents work separately: the Maker proposes, the Checker verifies.

**Action:** Pause on the landing headline and animated agents.

### 0:18–0:34 — Launch overview

**On screen:** Click **Launch Four Eyes**.

**Narration:**
> This is the connected financial operations workspace. It brings treasury status, vendors, invoices, approvals, transactions, security, and audit history into one governed workflow.

**Action:** Arrive at the Overview Dashboard.

### 0:34–0:50 — Overview dashboard

**On screen:** Treasury, invoice, approval, rejection, and agent cards.

**Narration:**
> The dashboard shows the real current state of the desk: processed invoices, approvals, blocked payments, agent activity, and the Sepolia treasury connection.

**Action:** Point to the three agent cards and dashboard totals.

### 0:50–1:12 — Treasury setup

**On screen:** Click **Manage Treasury**, then `#/treasury`.

**Narration:**
> The Treasury view connects the website to the configured Bloxchain governed account. We can inspect the live account address, network, owner, recovery, broadcaster, timelock, protocol, balance, and role preflight.

**Action:** Show the wallet status and Bloxchain treasury details. Open the role architecture section.

### 1:12–1:32 — Real authorization boundary

**On screen:** Treasury role and preflight cards.

**Narration:**
> The Maker and Checker are separate identities with separate responsibilities. No agent becomes the Owner or Broadcaster. The application keeps execution unavailable until each required role and permission is verified.

**Action:** Briefly show missing or pending role requirements. Do not imply that roles are active unless `/api/state` confirms them.

### 1:32–1:48 — Vendors

**On screen:** Navigate to Vendors.

**Narration:**
> Trusted vendor records are independent source-of-truth data. Each vendor contains a registered wallet, vendor identity, purchase orders, and a permitted payment limit.

**Action:** Open or point to a vendor record and its wallet address.

### 1:48–2:08 — Legitimate invoice upload

**On screen:** Navigate to Invoices and upload `03-CC-0458.pdf`.

**Narration:**
> Now an invoice enters the system. We upload the actual PDF, and the backend extracts the supplier, invoice number, purchase order, amount, recipient wallet, and network fields.

**Action:** Select the PDF, start upload/extraction, and open the extracted invoice preview.

### 2:08–2:32 — Maker and Checker

**On screen:** Navigate to Agent Desk.

**Narration:**
> The Maker reads the extracted information and generates a structured payment proposal. It does not verify or authorize the payment.

**Pause:** 3 seconds.

**Narration:**
> The independent Checker retrieves the vendor and purchase-order records. It compares the recipient, amount, order, currency, duplicate status, and proposal integrity before producing a decision.

**Action:** Expand the Checker evidence or verification checklist.

### 2:32–2:48 — Approval state

**On screen:** Open Approvals for the processed invoice.

**Narration:**
> For a valid invoice, the desk records the approved verification result. Authorization is a separate stage. It requires the actual Bloxchain operation permissions, signatures, and timelock conditions.

**Action:** Show the Maker proposal, Checker evidence, and authorization lifecycle. Do not show an execution as successful unless it is confirmed on-chain.

### 2:48–3:10 — Fraudulent invoice

**On screen:** Return to Invoices and upload `16-CC-0461.pdf`.

**Narration:**
> We test a suspicious invoice whose payment wallet differs from the trusted vendor registry.

**Action:** Upload and process the PDF.

**Narration:**
> The Maker can still generate a proposal, but that proposal is never sufficient for execution.

### 3:10–3:28 — Security result

**On screen:** Agent Desk or Security page.

**Narration:**
> The Checker compares the requested recipient against the independently registered address and detects the mismatch. The payment is rejected, no authorization is granted, and no funds are submitted.

**Action:** Show the mismatch, rejection reason, blocked status, and incident details.

### 3:28–3:42 — Batch and audit

**On screen:** Batch upload, then Audit History.

**Narration:**
> The same workflow can process multiple invoices. Results are calculated from each invoice's extraction and independent verification outcome. Audit History preserves only events that actually occurred.

**Action:** Show batch progress or batch result, then open a chronological audit event.

### 3:42–4:00 — Transactions and close

**On screen:** Transactions, followed by Dashboard.

**Narration:**
> Transactions show real submission and settlement outcomes. Until the on-chain role and authorization requirements are satisfied, the application accurately reports the pending or unavailable state.

**Pause:** 2 seconds.

**Narration:**
> Four Eyes. Two Agents. One Decision. Zero Blind Trust.

**Action:** Return to the Overview Dashboard and hold for 3 seconds.

## Recording Notes

- Do not claim a transaction succeeded unless a real transaction hash and confirmed chain status are visible.
- Do not accept wallet signatures for this recording unless the live authorization flow is intentional and user-approved.
- Record the Landing → Overview → Treasury → Vendors → Invoice → Agent Desk → Approvals → Fraud Invoice → Security → Batch → Audit → Overview sequence.
- Keep every page visible long enough for the viewer to read its central status cards.
