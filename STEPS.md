# Steps to finish Four Eyes for real

Work top to bottom. Each step depends on the one before. Times are IST and assume a submission deadline of Sunday 10:30 PM. Confirm that deadline first.

Rules for the whole run:

- Test wallets and test ETH only. Never connect a wallet that holds real funds.
- Never paste a private key or seed phrase into a chat, a prompt, a log or git.
- Use personal accounts. Keep work code, data and accounts out of this project.
- Commit small and often. The event is judged as built from scratch.

---

## A. Tonight: get the app running (30 to 60 minutes)

The React dashboard in `web/` was written without being run, so expect to fix a few build errors here. `AGENT-PROMPT.txt` is a prompt you can paste into a coding agent in VS Code to do steps 2 to 4 with you.

1. Install Node.js 20.11 or newer and git.
2. Unzip the project, open a terminal in the `four-eyes` folder, and run:
   ```
   npm install
   npm run seed
   npm start
   ```
   Open http://localhost:4004. This is the classic dashboard, which needs no build. Press **Run both agents on every invoice**. You should see 15 passed, 5 refused, and "5 of 5" bad invoices caught. If this fails, stop and fix it before anything else.
3. Stop the server (Ctrl+C) and build the React dashboard:
   ```
   npm run typecheck:web
   npm run build
   npm start
   ```
   Fix any errors the first two commands print, then open http://localhost:4004 again. You should now see the React dashboard, with the classic one at http://localhost:4004/classic/.
4. In the React dashboard: press **Run both agents on every invoice** (15 passed, 5 refused, 5 of 5 caught), then **Add an invoice**, choose **Prompt injection**, and add it. The Checker should refuse it.

If the React build cannot be fixed in an hour, carry on with the classic dashboard. It does everything the demo needs.

## B. Tonight: paperwork (20 minutes)

5. ETHGlobal dashboard: confirm you are registered, the exact deadline, your track ("from scratch"), the video rules and the AI-use disclosure rule.
6. Create a public GitHub repo on a personal account. First commit: `README.md`, `FEEDBACK.md`, `.gitignore`, `package.json`.
7. Commit the rest in a few logical commits (database, agents, chain module, dashboard) rather than one dump.

## C. Tonight: wallets and test ETH (30 to 60 minutes)

8. In a fresh browser profile, create one wallet with five accounts:

   | Account | Role | Needs test ETH |
   |---|---|---|
   | Owner | Owner | Yes, most (about 0.1) |
   | Broadcaster | Broadcaster | Yes, a little |
   | Recovery | Recovery | No |
   | Maker | MAKER | Yes, a little |
   | Checker | CHECKER | Yes, a little (only for the refusal tests) |

9. Get Sepolia ETH. Start with Owner. Try the Google Cloud Web3 faucet, the Metana faucet, and the pk910 mining faucet.
10. The deploy uses about 16.16 million gas. Check the gas price on sepolia.etherscan.io: at 1 gwei it costs about 0.016 ETH, at 5 gwei about 0.08 ETH.

## D. Tonight: the governed account, no code (60 to 90 minutes)

Follow the Bloxchain "Team treasury" guide: https://docs.bloxchain.app/guides/team-treasury

11. bloxchain.app, connect Owner, Discover, Treasury, deploy. Time lock: 1 day.
12. On-chain access, Roles: create `MAKER` and `CHECKER`. Add the Maker and Checker addresses.
13. Policies, Actions, `NATIVE_TRANSFER`, Manage permissions:

    | Path | Request | Approval steps | Execute |
    |---|---|---|---|
    | Delayed release | MAKER | CHECKER | with the approval |
    | Signed approval | MAKER | CHECKER | Broadcaster |
    | One signature | empty | empty | empty |

14. Policies, Gates: grant the gates for MAKER and CHECKER.
15. Assets, Receive: send 0.01 ETH from Owner to the account.
16. Prove one payment by hand with the browser wallets:
    - Maker: New request, Transfer, 0.0001 ETH, method **Wallet**, Submit.
    - Checker: Approvals, open it, switch to **Sign**, sign.
    - On the Approved tab: **Share to another device**, **Download**. Save the file in the project folder as `reference.bloxmeta.json`.
    - Broadcaster: Execute. History should say Executed.
17. Maker: submit a second request by **Wallet** and leave it pending. Note its number. The refusal tests use it.

If step 16 fails, check in this order: permissions (Flow incomplete), gates (Gates mismatch), balances.

Sleep.

## E. Tomorrow morning: connect the app (30 minutes)

18. Copy `.env.example` to `.env`. Fill in:
    - `RPC_URL`: a Sepolia endpoint.
    - `ACCOUNT_ADDRESS`: the governed account.
    - `MAKER_PRIVATE_KEY` and `CHECKER_PRIVATE_KEY`: exported from the test wallet. Never the Owner, Broadcaster or Recovery key.
19. Run `npm run state`. It must show both agents with their roles and no warnings.
20. Run `npm start`. The dashboard should say **Live on Sepolia**, and every line in the **Preflight** panel should be green.

## F. Tomorrow morning: the allowed payment (60 minutes, expect debugging)

21. Clear decisions, pick the first invoice, then in order: **Read invoice**, **Post request on-chain**, **Check against the chain**, **Sign approval file**, **Download signed file**.
22. Run `npm run check-file -- signed/<the file>`. It compares the structure with `reference.bloxmeta.json`. Fix any difference before importing.
23. In the Platform: Approvals, **Import signed file**, read the preview, **Add to Approved**, **Execute** with Broadcaster.
24. Paste the transaction link into the dashboard and press **Save link**. The Account eye should turn to Settled.

This is the part of the code that has never run against a real account. When something fails, copy the error text (never a key) and get it fixed before moving on.

Fallback if signing from the app will not work: let the app show the Checker's verdict, then sign the approval in the Platform with the Checker wallet. Say so in the README.

## G. Tomorrow morning: the rejections (30 minutes)

25. **Break-it lab**, with the pending request number from step 17:
    - **Maker approves a request**: must be refused.
    - **Checker approves before the time lock ends**: must be refused.
    - **Checker creates a payment request**: must be refused.
26. Each refusal appears under **Evidence** with an explorer link. You need at least one.
27. The look-alike scene: pick invoice LP-3303, **Read invoice**, **Post request on-chain**, **Check against the chain**. The Checker refuses. Cancel the request in the Platform and save the link.

## H. Tomorrow midday: the full run (30 minutes)

28. Press **Run both agents on every invoice**.
29. Settle two more valid invoices on-chain (repeat step 21 to 24). Execute each signed file right after signing: files expire after one hour, and one signer's approvals must be executed in order.
30. **Copy results as Markdown** and **Copy as Markdown** under Evidence. Paste both into `README.md`.

## I. Tomorrow afternoon: write-up and video (3 hours)

31. `README.md`: fill the evidence table, the results table, the Status section and the AI-use section. Delete the placeholder lines.
32. `FEEDBACK.md`: confirm each item against what you saw, delete any you could not reproduce, add your own. Delete the note at the top.
33. Check the repo: no `.env`, no `.bloxmeta.json`, no keys in any commit.
34. Record the video, 2 to 4 minutes:

    | Time | Shot |
    |---|---|
    | 0:00 to 0:20 | The four actors and the one-line pitch |
    | 0:20 to 1:30 | Allowed: read, post, check, sign, import, execute, explorer |
    | 1:30 to 2:20 | Rejected: the Break-it lab and the reverted transactions |
    | 2:20 to 3:00 | Look-alike wallet refused, request cancelled |
    | 3:00 to 3:30 | Add a prompt-injection invoice live, then the score |

35. Upload the video and open the link in a private window to check it plays.

## J. Tomorrow evening: submit (by 8:30 PM)

36. Bloxchain Builder Feedback Form: https://forms.gle/DKkTisEkeEeh7nay7 with the repo URL and the link to `FEEDBACK.md`.
37. ETHGlobal submission: description, repo, video. Select the Particle CS prize, explain how Bloxchain is used, and state that the feedback form is completed.
38. Clone the public repo into a new folder and follow your own README once.
39. Submit. The last two hours are buffer only.

---

## If you fall behind, cut in this order

1. Step 29 (extra settled invoices).
2. The third refusal test.
3. The language model (the text parser is enough).

Never cut: one allowed and one rejected on-chain link, the video, `FEEDBACK.md`, the feedback form.
