import { useRef, useState } from 'react';
import { effectiveStack } from '../../shared/tree.ts';
import { gradeAction } from '../logic/grade.ts';
import { addAnswer } from '../logic/progress.ts';
import { runout, type Runout } from '../logic/runout.ts';
import { useStreets } from '../logic/streets.ts';
import type { Action, Spot } from '../logic/types.ts';
import { TableView } from '../parts/TableView.tsx';
import { Verdict } from '../parts/Verdict.tsx';

const APPROXIMATE_ABOVE = 10;

export function Play({ next, whenEmpty, onExit }: { next: () => Spot | null; whenEmpty: string; onExit: () => void }) {
  const [spot, setSpot] = useState(next);
  const [action, setAction] = useState<Action | null>(null);
  const [shown, setShown] = useState<Runout | null>(null);
  const [unsaved, setUnsaved] = useState(false);
  const [score, setScore] = useState({ hands: 0, right: 0 });
  const street = useStreets(shown);
  const answered = useRef(false); // set at once: a second tap may come before the screen changes

  if (!spot) {
    return (
      <main className="page center">
        <p>{whenEmpty}</p>
        <button className="primary" onClick={onExit}>Voltar</button>
      </main>
    );
  }

  const { node, table } = spot;
  const decide = (a: Action) => {
    if (answered.current) return;
    answered.current = true;
    const { grade, costPrize, costPct } = gradeAction(spot, a);
    const saved = addAnswer({ at: Date.now(), tableId: table.info.id, nodeId: node.id, hand: spot.hand, action: a, grade, costPrize, costPct });
    setUnsaved(!saved);
    setScore((s) => ({ hands: s.hands + 1, right: s.right + (grade === 'certo' ? 1 : 0) }));
    setShown(a === 'allin' ? runout(spot, Math.random) : null);
    setAction(a);
  };
  const deal = () => {
    answered.current = false;
    setAction(null);
    setShown(null);
    setSpot(next());
  };

  const { stacks } = table.info;
  const size = effectiveStack(stacks, node.seat, node.allIns);
  return (
    <main className="play">
      <TableView spot={spot} action={action} runout={shown} street={street} score={score} onExit={onExit} />
      {action ? (
        <Verdict spot={spot} action={action} runout={shown} over={street === 6} unsaved={unsaved} onNext={deal} />
      ) : (
        <section className="decide" aria-label="Sua decisão">
          {size > APPROXIMATE_ABOVE && (
            <p className="hint">Com mais de 10bb isto é uma aproximação: no jogo real também existe o raise pequeno.</p>
          )}
          <div className="actions">
            <button className="fold" onClick={() => decide('fold')}>Fold</button>
            <button className="allin" onClick={() => decide('allin')}>{node.allIns.length > 0 ? 'Call' : 'All-in'}</button>
          </div>
        </section>
      )}
    </main>
  );
}
