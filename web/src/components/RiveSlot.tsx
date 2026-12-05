// Optional Rive animation. A .riv file is a binary made in the Rive editor, so
// this project cannot ship one as source. Drop yours at
//   web/public/animations/four-eyes.riv
// and it appears here. Without the file this renders nothing.

import { lazy, Suspense, useEffect, useState } from 'react';
import { ErrorBoundary } from './fx/ErrorBoundary';

const RIVE_FILE = '/animations/four-eyes.riv';
const RivePlayer = lazy(() => import('./RivePlayer'));

export function RiveSlot() {
  const [present, setPresent] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(RIVE_FILE, { method: 'HEAD' })
      .then((res) => {
        // The Vite dev server answers a missing file with the app's HTML page, so check the type too.
        const type = res.headers.get('content-type') ?? '';
        if (!cancelled && res.ok && !type.includes('text/html')) setPresent(true);
      })
      .catch(() => {
        /* no file, no animation */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!present) return null;
  return (
    <ErrorBoundary>
      <Suspense fallback={null}>
        <div className="rive-slot">
          <RivePlayer src={RIVE_FILE} />
        </div>
      </Suspense>
    </ErrorBoundary>
  );
}
