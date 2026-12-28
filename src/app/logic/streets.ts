import { useEffect, useState } from 'react';
import type { Runout } from './runout.ts';

/** How much of the hand has been played out: cards on the board, then 6 once the pot has an owner. */
export type Street = 0 | 3 | 4 | 5 | 6;

const CONTESTED: [Street, number][] = [[3, 1500], [4, 3000], [5, 4500], [6, 5700]];
const UNCONTESTED: [Street, number][] = [[6, 700]];

/** Flop, turn and river, one at a time. The answer never waits for this. */
export function useStreets(runout: Runout | null): Street {
  const [shown, setShown] = useState<{ of: Runout | null; street: Street }>({ of: null, street: 0 });
  useEffect(() => {
    if (!runout) return;
    if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setShown({ of: runout, street: 6 });
      return;
    }
    const steps = runout.board.length > 0 ? CONTESTED : UNCONTESTED;
    const timers = steps.map(([street, ms]) => setTimeout(() => setShown({ of: runout, street }), ms));
    return () => timers.forEach(clearTimeout);
  }, [runout]);
  return shown.of === runout ? shown.street : 0;
}
