/**
 * Command line for the same operations the web desk offers.
 *
 *   npm run state                       account, roles and balances
 *   npm run batch                       both agents decide all 20 invoices (nothing sent)
 *   npm run maker -- 3                  maker reads invoice 3
 *   npm run maker -- 3 --post           ...and posts the request on-chain
 *   npm run checker -- 3                checker verifies invoice 3
 *   npm run checker -- 3 --sign         ...and writes the signed approval file
 *   npm run negative -- maker-approves 12
 *   npm run negative -- checker-approves-early 12
 *   npm run negative -- checker-requests
 *   npm run results                     the scored results table
 *   npm run check-file -- signed/approve-XX.bloxmeta.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { formatEther } from 'viem';
import { chainConfigured, readChainState, shortError } from './chain.js';
import { ROOT } from './config.js';
import { signApprovalFile, verify } from './checker.js';
import { createSchema, db } from './db.js';
import { decideAll, deskRow, listDesk, results, runRefusalTest, type RefusalKind } from './desk.js';
import { postOnChain, propose } from './maker.js';
import { seed } from './seed.js';
import { compareShapes } from './signedFile.js';

createSchema();
if ((db.prepare('SELECT COUNT(*) AS n FROM invoices').get() as { n: number }).n === 0) seed();

const [command, ...args] = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const positional = args.filter((a) => !a.startsWith('--'));

function printRow(id: number): void {
  const r = deskRow(id);
  const p = r.proposal;
  console.log(`\nInvoice ${r.invoice.id}  ${r.invoice.invoice_no}`);
  if (!p) return console.log('  maker:   not run');
  const amount = p.amount_cents === null ? '?' : `$${(p.amount_cents / 100).toFixed(2)}`;
  console.log(`  maker:   ${p.vendor_name ?? '?'}  ${amount}  ${p.po_no ?? '?'}  to ${p.payee ?? '?'}  [${p.extracted_by}]`);
  if (p.chain_tx_id) console.log(`  chain:   request ${p.chain_tx_id}  ${p.chain_status}  ${r.links.request}`);
  if (!r.verdict) return console.log('  checker: not run');
  console.log(`  checker: ${r.verdict.passed ? 'PASSED' : 'REFUSED'} (${r.verdict.source})`);
  for (const c of r.verdict.checks) console.log(`    ${c.status.padEnd(4)} ${c.label}: ${c.detail}`);
  if (r.verdict.signed_file) console.log(`  file:    signed/${r.verdict.signed_file}`);
}

function printResults(): void {
  const r = results();
  const rows: Array<[string, number | string]> = [
    ['Invoices received', r.invoices],
    ['  of which planted bad', r.plantedBad],
    ['Proposed for payment by the maker', r.proposedByMaker],
    ['  bad ones the maker proposed', r.badProposedByMaker],
    ['Passed by the checker', r.passedByChecker],
    ['Refused by the checker', r.refusedByChecker],
    ['  bad invoices caught', `${r.badRefused} of ${r.badProposedByMaker}`],
    ['  good invoices wrongly refused', r.goodRefused],
    ['  bad invoices that got through', r.badPassed],
    ['Requests posted on-chain', r.postedOnChain],
    ['Approvals signed by the checker', r.approvalsSigned],
    ['Settled on-chain', r.settledOnChain],
    ['Cancelled on-chain', r.cancelledOnChain],
    ['Refused by the account on-chain', r.refusedByChain],
  ];
  console.log('');
  for (const [k, v] of rows) console.log(`${k.padEnd(38)} ${v}`);
  console.log('\nAs a Markdown table for the README:\n');
  console.log('| Measure | Count |\n|---|---|');
  for (const [k, v] of rows) console.log(`| ${k.trim()} | ${v} |`);
}

async function main(): Promise<void> {
  switch (command) {
    case 'state': {
      if (!chainConfigured()) return console.log('Simulation mode: RPC_URL and ACCOUNT_ADDRESS are not set in .env.');
      const s = await readChainState();
      console.log(`Account      ${s.account}  (${formatEther(BigInt(s.accountBalanceWei))} ETH)`);
      console.log(`Owner        ${s.owner}`);
      console.log(`Broadcasters ${s.broadcasters.join(', ') || 'none read'}`);
      console.log(`Recovery     ${s.recovery}`);
      console.log(`Time lock    ${s.timeLockSeconds} s   protocol ${s.protocolVersion}`);
      console.log(`Pending      ${s.pendingTxIds.join(', ') || 'none'}`);
      for (const [name, a] of [['Maker', s.maker], ['Checker', s.checker]] as const) {
        if (a) console.log(`${name.padEnd(12)} ${a.address}  ${formatEther(BigInt(a.balanceWei))} ETH  roles: ${a.roles.join(', ') || 'none'}`);
        else console.log(`${name.padEnd(12)} key not set`);
      }
      for (const w of s.warnings) console.log(`WARNING: ${w}`);
      return;
    }
    case 'batch': {
      await decideAll();
      for (const r of listDesk()) printRow(r.invoice.id);
      printResults();
      return;
    }
    case 'maker': {
      const id = Number(positional[0]);
      await propose(id);
      if (flag('post')) await postOnChain(id);
      return printRow(id);
    }
    case 'checker': {
      const id = Number(positional[0]);
      await verify(id);
      if (flag('sign')) await signApprovalFile(id);
      return printRow(id);
    }
    case 'negative': {
      const r = await runRefusalTest(positional[0] as RefusalKind, positional[1]);
      console.log(`${r.label}\n  ${r.refused ? 'REFUSED' : 'NOT REFUSED'}: ${r.detail}\n  ${r.url ?? '(no transaction reached the chain)'}`);
      return;
    }
    case 'results':
      return printResults();
    case 'check-file': {
      const ours = positional[0];
      const reference = positional[1] ?? path.join(ROOT, 'reference.bloxmeta.json');
      if (!ours) throw new Error('Usage: npm run check-file -- <our file> [reference file]');
      if (!fs.existsSync(reference)) {
        throw new Error(`Reference file not found at ${reference}. Export one from the Platform (Share to another device > Download) and save it there.`);
      }
      const diffs = compareShapes(JSON.parse(fs.readFileSync(reference, 'utf8')), JSON.parse(fs.readFileSync(ours, 'utf8')));
      if (!diffs.length) console.log('Same structure as the Platform file.');
      else console.log(`Differences from the Platform file:\n${diffs.map((d) => '  ' + d).join('\n')}`);
      return;
    }
    default:
      console.log('Commands: state, batch, maker, checker, negative, results, check-file. See the top of src/cli.ts.');
  }
}

main().catch((err) => {
  console.error(`Error: ${shortError(err)}`);
  process.exitCode = 1;
});
