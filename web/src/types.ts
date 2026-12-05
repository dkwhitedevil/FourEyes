// Shapes returned by the API in src/server.ts. Keep in step with src/db.ts and src/desk.ts.

export type CheckStatus = 'pass' | 'fail' | 'skip';

export interface Check {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

export interface Proposal {
  id: number;
  invoice_id: number;
  vendor_name: string | null;
  invoice_no: string | null;
  po_no: string | null;
  amount_cents: number | null;
  amount_wei: string | null;
  payee: string | null;
  extracted_by: string;
  note: string | null;
  created_at: string;
  chain_tx_id: string | null;
  request_tx_hash: string | null;
  chain_status: string | null;
  settle_tx_hash: string | null;
}

export interface Verdict {
  id: number;
  proposal_id: number;
  passed: number;
  source: string;
  reason: string | null;
  created_at: string;
  signed_file: string | null;
  signed_deadline: number | null;
  signer: string | null;
  checks: Check[];
  headline: string | null;
}

export interface DeskRow {
  invoice: {
    id: number;
    invoice_no: string;
    received_at: string;
    raw_text: string;
    origin: string;
  };
  proposal: Proposal | null;
  verdict: Verdict | null;
  links: { request: string | null; settle: string | null };
}

export interface Results {
  invoices: number;
  manualInvoices: number;
  plantedBad: number;
  proposedByMaker: number;
  badProposedByMaker: number;
  checked: number;
  passedByChecker: number;
  refusedByChecker: number;
  badRefused: number;
  goodRefused: number;
  badPassed: number;
  postedOnChain: number;
  approvalsSigned: number;
  settledOnChain: number;
  cancelledOnChain: number;
  refusedByChain: number;
}

export interface Evidence {
  id: number;
  ts: string;
  kind: string;
  label: string;
  tx_hash: string | null;
  outcome: string;
  detail: string | null;
  url: string | null;
}

export interface AgentOnChain {
  address: string;
  balanceWei: string;
  roles: string[];
}

export interface ChainState {
  chainId: number;
  account: string;
  owner: string | null;
  recovery: string | null;
  broadcasters: string[];
  timeLockSeconds: string | null;
  protocolVersion: string | null;
  accountBalanceWei: string;
  pendingTxIds: string[];
  maker: AgentOnChain | null;
  checker: AgentOnChain | null;
  warnings: string[];
}

export interface PreflightItem {
  label: string;
  /** true = ready, false = needs fixing, null = cannot tell yet */
  ok: boolean | null;
  detail: string;
}

export interface Vendor {
  id: number;
  name: string;
  address: string;
  active: number;
}

export interface AppState {
  mode: 'onchain' | 'simulation';
  extractor: string;
  modelConfigured: boolean;
  account: string | null;
  accountUrl: string | null;
  platformUrl: string | null;
  makerAddress: string | null;
  checkerAddress: string | null;
  weiPerUsd: string;
  vendors: Vendor[];
  chain: ChainState | null;
  chainError: string | null;
  preflight: PreflightItem[];
}

export interface Desk {
  rows: DeskRow[];
  results: Results | null;
  evidence: Evidence[];
}

export interface RefusalResult {
  hash: string | null;
  refused: boolean;
  detail: string;
  label: string;
  url: string | null;
}

export type LaneState = 'shut' | 'open' | 'no' | 'wait';

export interface Lane {
  state: LaneState;
  main: string;
  sub: string;
}

export interface Lanes {
  maker: Lane;
  checker: Lane;
  person: Lane;
  account: Lane;
}

export type DetailTab = 'next' | 'checks' | 'read' | 'invoice';

export interface ToastItem {
  id: number;
  message: string;
  bad: boolean;
}
