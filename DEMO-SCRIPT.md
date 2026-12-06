# Four Eyes Demo Script

Target duration: 3 minutes 55 seconds.

## 0:00–0:15 Landing
Introduce Four Eyes and the autonomous AI payments risk. Click Launch Four Eyes.

## 0:15–0:30 Dashboard
Show live invoice, approval, rejection, security, and agent status values.

## 0:30–0:55 Treasury
Open the Sepolia Treasury and show actual wallet, account, balance, protocol, and role state. Do not claim Maker or Checker roles are active until `/api/state` confirms them.

## 0:55–1:10 Vendors
Open a trusted vendor and show registered recipient wallet, purchase order, and payment limit.

## 1:10–1:25 Legitimate invoice
Upload `03-CC-0458.pdf`. Show extracted fields and use Process Invoice.

## 1:25–1:50 Agent Desk
Show Maker proposal and independent Checker validation. Stop before navigation if the user needs time to inspect the final decision.

## 1:50–2:10 Approvals
Show the exact proposal and authorization state. Explain that real execution remains blocked until Bloxchain role authorization is verified.

## 2:10–2:25 Transactions
Show actual transaction status. If none exists, clearly show the no-transaction/unavailable state instead of fabricating evidence.

## 2:25–2:40 Manipulated recipient
Upload `16-CC-0461.pdf`, process it, and show the recipient mismatch.

## 2:40–3:00 Security
Open the Security report and compare trusted versus requested recipient. Show payment remains blocked.

## 3:10–3:30 Batch
Upload multiple real sample PDFs. Show only backend-reported parsed and processing counts. Do not broadcast transactions.

## 3:30–3:45 Audit
Show chronological persistent audit events.

## 3:45–3:55 Closing
Return to Dashboard and close with: “Two Agents. One Decision. Zero Blind Trust.”
