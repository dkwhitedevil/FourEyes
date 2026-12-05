import logoUrl from '../assets/logo.svg';
import { short } from '../lib/desk';
import type { AppState } from '../types';

interface Props {
  app: AppState | null;
  busy: boolean;
  onRefreshChain: () => void;
  onReset: () => void;
}

export function TopBar({ app, busy, onRefreshChain, onReset }: Props) {
  const live = app?.mode === 'onchain';
  const pending = app?.chain?.pendingTxIds?.length ?? 0;

  return (
    <header className="topbar">
      <h1 className="brand">
        <img className="brand-logo" src={logoUrl} alt="Four Eyes" width={270} height={48} />
      </h1>

      <div className="topbar-chips" aria-live="polite">
        {app ? (
          <>
            <span className={`badge ${live ? 'green' : 'yellow'}`}>{live ? 'Live on Sepolia' : 'Simulation'}</span>
            <span className="badge">Maker reads with the {app.extractor}</span>
            {live && app.account && app.accountUrl ? (
              <a className="badge blue" href={app.accountUrl} target="_blank" rel="noopener">
                Account {short(app.account)}
              </a>
            ) : null}
            {pending ? (
              <span className="badge pink">
                {pending} request{pending === 1 ? '' : 's'} holding
              </span>
            ) : null}
          </>
        ) : (
          <span className="badge grey">Connecting to the desk</span>
        )}
      </div>

      <div className="topbar-actions">
        <button type="button" className="btn" disabled={busy || !live} onClick={onRefreshChain}>
          Refresh chain
        </button>
        <button type="button" className="btn btn-quiet" disabled={busy} onClick={onReset}>
          Clear decisions
        </button>
        <a className="btn btn-quiet" href="/classic/">
          Classic view
        </a>
      </div>
    </header>
  );
}
