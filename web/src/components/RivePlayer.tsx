// Loaded only when a .riv file exists (see RiveSlot.tsx), so the Rive runtime
// is not downloaded by people who never added one.

import { Alignment, Fit, Layout, useRive } from '@rive-app/react-canvas';

export default function RivePlayer({ src }: { src: string }) {
  const { RiveComponent } = useRive({
    src,
    autoplay: true,
    layout: new Layout({ fit: Fit.Contain, alignment: Alignment.Center }),
  });
  return <RiveComponent className="rive-canvas" aria-hidden="true" />;
}
