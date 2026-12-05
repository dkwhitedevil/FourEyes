// Plays once when a payment has settled: the four eyes arrive one after another.
// The animation data is web/src/assets/settled.json. Swap that file for any Lottie JSON.

import LottieImport from 'lottie-react';
import { useReducedMotion } from 'motion/react';
import settled from '../assets/settled.json';
import { ErrorBoundary } from './fx/ErrorBoundary';

// Some bundler setups hand back the module object instead of the component.
const Lottie: typeof LottieImport = (LottieImport as unknown as { default?: typeof LottieImport }).default ?? LottieImport;

export function SettledLottie() {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <ErrorBoundary>
      <Lottie className="settled-lottie" animationData={settled} loop={false} autoplay aria-hidden="true" />
    </ErrorBoundary>
  );
}
