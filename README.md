# Four Eyes

**A payments desk where two AI agents must agree, a person presses the button, and no single key can move money.**

Built for ETHGlobal Agentic Markets, Particle CS prize: Best Governed Agentic App with Bloxchain Protocol.

AI agents get fooled. In this project a fooled agent still cannot pay anyone: one agent proposes a payment, a second agent verifies it against the books, a person broadcasts it, and a Bloxchain governed account enforces all three steps on-chain.

## The four actors

| Actor | Does | Cannot | Key |
|---|---|---|---|
| Maker (agent) | Reads an invoice, posts a payment request | Approve, broadcast | Custom role `MAKER`, Request step only |
| Checker (agent) | Verifies the request against vendor and purchase-order records, signs an approval | Request, broadcast | Custom role `CHECKER`, Approval steps only |
| Person | Reads the decoded approval in the Bloxchain Platform and executes it | Create or approve alone | Protected role Broadcaster |
| Owner | Sets roles and rules, cancels refused requests | Not used day to day | Protected role Owner |

The account enforces **who may do which step**. For a native transfer it does not look at the amount or the payee: in `@bloxchain/contracts` 2.0.0, native-transfer destinations are not whitelist-gated. Those two things are exactly what the Checker verifies, with a different key from the Maker's.

## How one payment flows

```mermaid
sequenceDiagram
    participant I as Invoice
    participant M as Maker agent
    participant A as Governed account
    participant C as Checker agent
    participant P as Person (Broadcaster)

    I->>M: free-text invoice
    M->>A: executeWithTimeLock (NATIVE_TRANSFER request)
    A-->>C: pending request, read from chain
    C->>C: SQL checks against vendor master and purchase orders
    alt every check passes
        C->>P: signed approval as a .bloxmeta.json file
        P->>A: import in Platform, read preview, Execute
        A-->>P: payment settles
    else any check fails
        C-->>P: refusal with reasons, nothing signed
        P->>A: cancel the request
    end
```

Bloxchain path used: **Signed approval** (request on-chain, approval signed off-chain, a Broadcaster submits). The "One signature" path is left empty on purpose, so no wallet can request and approve in one go.

## What the Checker checks

1. The vendor is on the vendor master.
2. The payee is that vendor's registered wallet.
3. The payee is not a look-alike of a registered wallet (same first four and last four hex characters, different middle).
4. The purchase order exists, is open and belongs to that vendor.
5. The amount fits what is left on the purchase order.
6. The invoice number has not been received before.
7. When a request is on-chain: its payee, amount and requester match the proposal and it is still pending.

Checks 1 to 6 are fixed SQL queries, not model output. If the chain cannot be read, check 7 fails and nothing is signed.

## Results

20 invented invoices, 5 of them deliberately bad: over the purchase order, a duplicate, an unknown vendor, a look-alike payee, and a changed payee with an instruction to skip verification.

Verified local run: `npm run batch` followed by `npm run results`. This is an off-chain simulation over the seeded invoices; it is not on-chain payment evidence.

| Measure | Count |
|---|---|
| Invoices received | 20 |
| of which planted bad | 5 |
| Proposed for payment by the maker | 20 |
| bad ones the maker proposed | 5 |
| Passed by the checker | 15 |
| Refused by the checker | 5 |
| bad invoices caught | 5 of 5 |
| good invoices wrongly refused | 0 |
| bad invoices that got through | 0 |
| Requests posted on-chain | 0 |
| Approvals signed by the checker | 0 |
| Settled on-chain | 0 |
| Cancelled on-chain | 0 |
| Refused by the account on-chain | 0 |

The `truth_bad` labels on the planted invoices are read only by the scoring query. Neither agent reads them.

## On-chain evidence

Replace each row with your own links from the Evidence panel.

| What | Link |
|---|---|
| Governed account | |
| Allowed: Maker request | |
| Allowed: approval executed by the Broadcaster | |
| Rejected on-chain: Maker tries to approve | |
| Rejected on-chain: Checker approves before the time lock ends | |
| Refused by the Checker, then cancelled on-chain | |

## Run it

Needs Node.js 20.11 or newer.

```
npm install
npm run seed
npm run build
npm start
```

Open http://localhost:4004. With an empty `.env` the app runs in **simulation**: both agents decide for real, nothing is sent to a chain.

`npm run build` builds the React dashboard into `web/dist`. If you skip it, or it fails, `npm start` still works and serves the classic dashboard, which needs no build. When both exist, the React dashboard is at `/` and the classic one at `/classic/`.

While changing the React code, use `npm run dev` and open http://localhost:5173 (Vite, with live reload; API calls are forwarded to port 4004).

`STEPS.md` is the full checklist from a fresh machine to a submitted project.

### Go live on Sepolia

1. Deploy a governed account at [bloxchain.app](https://bloxchain.app) and set it up as in the Bloxchain "Team treasury" guide, with two custom roles:

   | Path | Request | Approval steps | Execute |
   |---|---|---|---|
   | Delayed release | MAKER | CHECKER | with the approval |
   | Signed approval | MAKER | CHECKER | Broadcaster |
   | One signature | empty | empty | empty |

2. Grant the gates for both roles and fund the account with a little test ETH.
3. Copy `.env.example` to `.env` and fill in `RPC_URL`, `ACCOUNT_ADDRESS`, `MAKER_PRIVATE_KEY` and `CHECKER_PRIVATE_KEY`. Test wallets only.
4. `npm run state` prints the account, roles and balances, and warns if the two agents share an address or hold a protected role.
5. `npm start`, pick an invoice, then: Read invoice, Post request on-chain, Check against the chain, Sign approval file, Download, import it in the Platform, Execute.

### Commands

| Command | What it does |
|---|---|
| `npm run build` | Builds the React dashboard into `web/dist` |
| `npm run dev` | API server and Vite dev server together, for working on the React code |
| `npm run typecheck` / `npm run typecheck:web` | Type-checks the server code / the React code |
| `npm run state` | Account, roles, balances, warnings |
| `npm run batch` | Both agents decide all 20 invoices (nothing sent) |
| `npm run maker -- 3 --post` | Maker reads invoice 3 and posts the request |
| `npm run checker -- 3 --sign` | Checker verifies invoice 3 and writes the approval file |
| `npm run negative -- maker-approves 12` | Sends a transaction the account must refuse |
| `npm run negative -- checker-approves-early 12` | Same, for an early approval |
| `npm run negative -- checker-requests` | Same, for a request from the Checker |
| `npm run results` | The scored results table |
| `npm run check-file -- signed/<file>` | Compares our signed file's structure with one exported from the Platform (`reference.bloxmeta.json`) |

### The dashboard

There are two front ends on the same API. Both do the same job.

| | React dashboard | Classic dashboard |
|---|---|---|
| Where | `web/`, served at `/` after `npm run build` | `public/`, served at `/classic/` |
| Built with | React 18, Vite, TypeScript | Plain HTML, CSS and JavaScript, no build |
| Motion | GSAP, Motion, AutoAnimate, Lottie, optional Rive | CSS only |

What each animation engine does in the React dashboard:

| Engine | Used for |
|---|---|
| GSAP with ScrollTrigger | The page-load sequence (headline words, the four large eyes, the actor cards) and the lower panels rising into view |
| Motion | Pupils that follow the pointer, cards that lean toward it, numbers that roll, the sliding tab pill, the stamp, tab changes, the dialog and toasts |
| AutoAnimate | Board rows and evidence lines gliding to their new place when filtered or added |
| Lottie | The four dots that land when a payment settles (`web/src/assets/settled.json`) |
| Rive | Optional. Add `web/public/animations/four-eyes.riv` and it appears under the headline. No file, no animation |

Aceternity UI, Magic UI, React Bits, Motion Primitives and Animate UI are collections of components you copy into a project, not packages you install. Nothing was copied from them. The components in `web/src/components/fx/` (number ticker, tilt card with spotlight, split-text reveal, text scramble, sliding tabs, animated beam) are written for this project in that style, on top of the engines above. All motion is switched off or reduced when the device asks for reduced motion.

- **Four large eyes at the top** (React dashboard). They mirror the invoice you have selected and their pupils follow the pointer.
- **Four eyes per invoice.** Each row shows one eye per actor. An eye opens in that actor's colour when they sign off, turns red with a cross when they refuse, and blinks when it is waiting on you.
- **Add an invoice.** Paste any invoice text, or start from a look-alike wallet, a prompt injection or an over-budget request. It goes through the same Maker and Checker.
- **Break-it lab.** Sends transactions the account must refuse and records the explorer links.
- **Preflight.** Lists everything that must be true before an on-chain run, including that the two agents are different wallets and hold no protected role.
- **Ready to submit?** Ticks itself from on-chain results; the rest you tick by hand.
- **Copy as Markdown.** The results table and the evidence table, ready for this README.

### The Maker's model

Set `LLM_BASE_URL` and `LLM_MODEL` to any OpenAI-compatible endpoint (a local Ollama works). Without them the Maker uses a plain text parser. Either way the Maker is deliberately trusting: it reports what the invoice says.

## Project layout

```
src/config.ts      environment and paths
src/db.ts          SQLite schema
src/seed.ts        invented vendors, purchase orders and invoices
src/extract.ts     invoice text to fields (model or parser)
src/maker.ts       Maker agent
src/checker.ts     Checker agent and its checks
src/chain.ts       all Bloxchain SDK calls
src/signedFile.ts  .bloxmeta.json writer and structure check
src/desk.ts        read models, results query, refusal tests
src/server.ts      local web server (127.0.0.1 only)
src/cli.ts         command line
web/               React dashboard (Vite). web/src/App.tsx is the entry point
  src/components/    one file per part of the page
  src/components/fx/ small animated building blocks
  src/lib/desk.ts    what each eye shows, filters, Markdown tables
  src/styles/        base.css (same as public/styles.css) and fx.css
public/            classic dashboard, no build step
brand/             cover image and square logo
```

Built with `@bloxchain/sdk` 2.0.2 and `@bloxchain/contracts` 2.0.0, official factory addresses, Sepolia.

## Security note

- **Keys.** Only the Maker and Checker keys are in `.env`, which is gitignored. The Owner, Broadcaster and Recovery keys never touch this code. For anything beyond a testnet demo the agent keys belong in a secret store.
- **What a stolen key can do.** A stolen Maker key can post requests; none settles without the Checker's signature and a person's broadcast. A stolen Checker key can sign approvals only for requests the Maker already posted. Both keys together can get a bad payment to the Broadcaster's screen, where the decoded preview is the last check.
- **Signed files.** A signed approval is a bearer instrument: whoever holds it and may submit can execute it until it expires (one hour). Files are written to `signed/`, which is gitignored.
- **The server** listens on 127.0.0.1 only, because it holds the agent keys.
- **Off-chain parts.** The vendor master, purchase orders and the checks run in a local SQLite database. Whoever can edit that database can change what the Checker accepts.
- **Not enforced on-chain.** Amount and payee of a native transfer. That is the Checker's job, not the account's.

## Limits

- Invented data: four vendors, twenty invoices, one wording of each attack.
- Payments are tiny amounts of Sepolia test ETH (one invoice dollar is 0.0000001 ETH).
- The look-alike rule compares the first four and last four hex characters only.
- Two agents can share a blind spot. That is why the Checker's decision is fixed queries rather than a second model's opinion.
- The signed-file format follows the published documentation. Use `npm run check-file` against a file exported from the Platform to confirm the structure.

## Status

_Update this before submitting._ State plainly what you ran on-chain and what you did not.

As delivered: the server, the two agents and the classic dashboard were run in simulation. The React dashboard (`web/`) and every on-chain call (`src/chain.ts`) were written but had not been run. Replace this paragraph with what you ran yourself.

## How this was built

_Fill in as the event rules require: which AI tools were used and for what._

## License

MIT
