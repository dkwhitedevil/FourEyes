# Four Eyes Demo — Narration Script

**Target length:** 3–4 minutes

## 0:00–0:20 — Introduction
"Welcome to Four Eyes, a Maker–Checker payment control desk for governed Bloxchain accounts. This demonstration uses the live local application and live Sepolia state."

## 0:20–0:55 — Landing and Treasury
"The overview shows the Maker, Checker, person approval, and account execution stages. We move to the Treasury view to inspect the live Bloxchain account."

## 0:55–1:20 — On-chain configuration
"The Treasury is on Sepolia. The current account has an Owner, Broadcaster, Recovery address, and a one-day timelock. Its preflight status clearly shows whether Maker and Checker roles, role permissions, funding, and agent wallets are ready."

## 1:20–1:55 — Legitimate invoice
"Next, we submit a clean vendor invoice through the real application workflow. The Maker extracts and proposes the payment fields, while the Checker independently verifies the vendor, wallet, amount, and security checks."

## 1:55–2:25 — Real authorization boundary
"If live role configuration and agent credentials are present, the application may submit a real payment only after the required wallets confirm and the on-chain inner outcome succeeds. The demo must not show a fabricated authorization or successful payment."

## 2:25–2:55 — Fraudulent invoice
"We submit a look-alike wallet invoice. The application compares it against the vendor registry and rejects the mismatch. This rejection is tested through the same UI and backend logic used for legitimate invoices."

## 2:55–3:20 — Audit and history
"The evidence view shows transaction history and audit records without exposing private keys or API secrets. Any payment or security result shown here comes from actual backend responses."

## 3:20–3:55 — Etherscan verification
"We open the Sepolia Etherscan address for the configured Treasury. This provides an independent read of account balance and transactions. Because the current Treasury has no Maker or Checker credentials and its account balance is zero, live payment execution remains blocked."

## 3:55–4:00 — Close
"Four Eyes is therefore demonstrating the verified UI and security workflow honestly: real state is shown, while unsupported or unsuccessful blockchain actions are clearly reported rather than fabricated."
