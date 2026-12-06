import { AnimatePresence, motion } from 'motion/react';
import type { AppState } from '../types';

const appear = {
  initial: { opacity: 0, y: -8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.2 },
};

export function Alerts({ app, loadError }: { app: AppState | null; loadError: string | null }) {
  const live = app?.mode === 'onchain';
  const problems: string[] = [];
  if (app?.chainError) problems.push(`Could not reach the account: ${app.chainError}`);
  problems.push(
    ...(app?.chain?.warnings ?? []).filter(
      (warning) => !warning.startsWith('Maker role:') && !warning.startsWith('Checker role:')
    )
  );

  return (
    <div className="alerts">
      <AnimatePresence initial={false}>
        {loadError ? (
          <motion.div key="load" className="alert bad" role="alert" {...appear}>
            <div>
              <strong>The desk did not load. </strong>
              {loadError} Start the server with "npm start", then reload this page.
            </div>
          </motion.div>
        ) : null}

        {app && !live ? (
          <motion.div key="sim" className="alert" {...appear}>
            <div>
              <strong>Simulation. </strong>
              Both agents decide for real, but nothing is sent to a chain. Copy .env.example to .env, fill it in and
              restart to go live.
            </div>
          </motion.div>
        ) : null}

        {problems.length ? (
          <motion.div key="problems" className="alert bad" role="alert" {...appear}>
            <div>
              <strong>Fix before you record. </strong>
              <ul>
                {problems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
