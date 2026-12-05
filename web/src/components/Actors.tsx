// The four actors, one colour each. The cards lean toward the pointer (TiltCard).
// Each card sits in a plain wrapper ("actor-slot") so the GSAP page-load timeline
// can move the wrapper while Motion tilts the card inside it.

import type { ReactNode } from 'react';
import { eth, short } from '../lib/desk';
import type { AgentOnChain, AppState } from '../types';
import { TiltCard } from './fx/TiltCard';

interface CardProps {
  cls: string;
  name: string;
  kind: string;
  can: string[];
  cannot: string[];
  foot: ReactNode;
}

function ActorCard({ cls, name, kind, can, cannot, foot }: CardProps) {
  return (
    <div className="actor-slot">
      <TiltCard className={`actor ${cls}`}>
        <div className="actor-top">
          <h3>{name}</h3>
          <p>{kind}</p>
        </div>
        <ul className="actor-powers">
          {can.map((text) => (
            <li key={text}>
              <b aria-hidden="true">✓</b>
              <span>{text}</span>
            </li>
          ))}
          {cannot.map((text) => (
            <li key={text}>
              <b aria-hidden="true">✕</b>
              <span>{text}</span>
            </li>
          ))}
        </ul>
        <div className="actor-foot">{foot}</div>
      </TiltCard>
    </div>
  );
}

function agentFoot(address: string | null | undefined, onchain: AgentOnChain | null | undefined): ReactNode {
  if (!address) return 'Key not set in .env';
  if (!onchain) return <span className="mono">{short(address)}</span>;
  return (
    <>
      <span className="mono">{short(address)}</span>{' '}
      <span className={`badge ${onchain.roles.length ? '' : 'red'}`}>
        {onchain.roles.length ? onchain.roles.join(', ') : 'no role'}
      </span>{' '}
      {eth(onchain.balanceWei)}
    </>
  );
}

export function Actors({ app }: { app: AppState | null }) {
  const c = app?.chain;
  const lockHours = c?.timeLockSeconds ? Math.round(Number(c.timeLockSeconds) / 3600) : 0;

  return (
    <section className="actors" aria-label="The four actors">
      <ActorCard
        cls="c-maker"
        name="Maker"
        kind="AI agent"
        can={['Reads the invoice', 'Posts a payment request']}
        cannot={['Cannot approve', 'Cannot broadcast']}
        foot={agentFoot(app?.makerAddress, c?.maker)}
      />
      <ActorCard
        cls="c-checker"
        name="Checker"
        kind="AI agent, different key"
        can={['Checks the books and the chain', 'Signs an approval']}
        cannot={['Cannot create a request', 'Cannot broadcast']}
        foot={agentFoot(app?.checkerAddress, c?.checker)}
      />
      <ActorCard
        cls="c-person"
        name="Person"
        kind="You, with the Broadcaster wallet"
        can={['Reads the decoded preview', 'Executes or cancels']}
        cannot={['Cannot skip the Checker']}
        foot={
          c?.broadcasters?.length ? (
            <span className="mono">{c.broadcasters.map((a) => short(a)).join(', ')}</span>
          ) : (
            'In the Bloxchain Platform'
          )
        }
      />
      <ActorCard
        cls="c-account"
        name="Account"
        kind="Bloxchain governed account"
        can={['Enforces who may do each step', 'Holds the money until all agree']}
        cannot={['Does not judge amount or payee']}
        foot={
          c && app?.accountUrl ? (
            <>
              <a href={app.accountUrl} target="_blank" rel="noopener">
                {short(c.account)}
              </a>{' '}
              {eth(c.accountBalanceWei)}
              {lockHours ? `, time lock ${lockHours} h` : ''}
            </>
          ) : (
            'Not connected'
          )
        }
      />
    </section>
  );
}
