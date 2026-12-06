export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  const path = `/${(req.query.path || []).join('/')}`;
  const method = String(req.method || 'GET').toUpperCase();

  if (method === 'GET' && path === '/api/state') {
    return res.status(200).json({
      mode: 'onchain',
      extractor: 'text parser',
      modelConfigured: false,
      account: process.env.ACCOUNT_ADDRESS || null,
      accountUrl: process.env.ACCOUNT_ADDRESS ? `https://sepolia.etherscan.io/address/${process.env.ACCOUNT_ADDRESS}` : null,
      platformUrl: process.env.ACCOUNT_ADDRESS ? `https://bloxchain.app/workspace/11155111/${process.env.ACCOUNT_ADDRESS}` : null,
      makerAddress: null,
      checkerAddress: null,
      weiPerUsd: '100000000000',
      vendors: [],
      chain: null,
      chainError: null,
      preflight: [
        { label: 'Production hosting', ok: true, detail: 'The public interface is available. Wallet-backed operations require the local Four Eyes server.' },
        { label: 'Local private-agent keys', ok: null, detail: 'Private agent keys are intentionally unavailable in this hosted interface.' },
      ],
    });
  }

  if (method === 'GET' && path === '/api/desk') {
    return res.status(200).json({ rows: [], results: null, evidence: [] });
  }

  if (method === 'GET' && path === '/api/dashboard') {
    return res.status(200).json({
      metrics: {
        totalInvoices: 0,
        pendingApprovals: 0,
        approvedInvoices: 0,
        successfulPayments: 0,
        rejectedInvoices: 0,
        blockedRequests: 0,
        blockedRequestedCents: 0,
        treasuryBalanceWei: null,
      },
      agents: {
        maker: { available: false, proposals: 0, lastActivity: null },
        checker: { available: false, verified: 0, rejected: 0, lastActivity: null },
        broadcaster: { available: false, pending: 0, successful: 0, failed: 0 },
      },
      recent: [],
    });
  }

  if (method === 'GET' && (path === '/api/payment-audit' || path === '/api/vendors')) {
    return res.status(200).json(path === '/api/vendors' ? { vendors: [] } : { audit: [] });
  }

  if (method === 'GET' && path === '/api/reset') {
    return res.status(200).json({ ok: true });
  }

  return res.status(503).json({
    error: 'This hosted demo is a public preview. Wallet signing and private-agent operations require the local Four Eyes server.',
  });
}
