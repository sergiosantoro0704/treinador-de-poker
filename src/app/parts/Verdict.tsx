import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { seatNames } from '../../shared/table.ts';
import { explain } from '../logic/explain.ts';
import { chips, prize } from '../logic/format.ts';
import { gradeAction } from '../logic/grade.ts';
import type { Runout } from '../logic/runout.ts';
import type { Action, Grade, Spot } from '../logic/types.ts';
import { RangeGrid } from './RangeGrid.tsx';

const TITLE: Record<Grade, string> = { certo: 'Certo', imprecisao: 'Imprecisão', erro: 'Erro', grave: 'Erro grave' };

/** Where a value sits on the ruler: fold is the middle, and small values are spread out. */
const place = (ev: number, pot: number) => Math.sign(ev) * Math.min(1, Math.sqrt(Math.abs(ev / pot)));

function Ruler({ label, value, at, play }: { label: string; value: string; at: number; play: string }) {
  return (
    <div className="ruler">
      <span className="name">{label}</span>
      <span className="track" aria-hidden="true">
        <span className={`mark ${at > 0 ? 'gain' : 'loss'}`} style={{ '--at': at } as CSSProperties} />
      </span>
      <span className="value"><span className="sr">{play}: </span>{value}</span>
    </div>
  );
}

function result(spot: Spot, runout: Runout): string {
  const names = seatNames(spot.table.info.stacks.length);
  if (runout.villains.length === 0) return 'Todos foldaram desta vez, e você levou o pote.';
  if (runout.winners.length > 1 && runout.winners.includes(spot.node.seat)) return 'Desta vez deu empate.';
  if (runout.winners.includes(spot.node.seat)) return 'Desta vez você ganhou a mão.';
  return `Desta vez ${runout.winners.map((w) => names[w]).join(' e ')} ganhou a mão.`;
}

interface Props {
  spot: Spot;
  action: Action;
  runout: Runout | null;
  /** The board is out: the winner can be told. */
  over: boolean;
  unsaved: boolean;
  onNext: () => void;
}

export function Verdict({ spot, action, runout, over, unsaved, onNext }: Props) {
  const [range, setRange] = useState(false);
  const next = useRef<HTMLButtonElement>(null);
  useEffect(() => next.current?.focus({ preventScroll: true }), []);

  const v = gradeAction(spot, action);
  const evChips = spot.spot.evChips[spot.hand];
  const evPrize = spot.spot.evPrize[spot.hand];
  const play = spot.node.allIns.length > 0 ? 'Call' : 'All-in';
  const best = v.best === 'fold' ? 'fold' : play.toLowerCase();

  return (
    <section className={`verdict ${v.grade}`} aria-label="Resultado">
      <h2>
        {TITLE[v.grade]}
        {v.costPrize > 0 && <small> {v.grade === 'certo' ? 'jogadas quase iguais' : `custou ${prize(v.costPrize).slice(1)}`}</small>}
      </h2>
      <p className="best">Melhor jogada: <strong>{best}</strong></p>

      <div className="rulers">
        <p className="scale" aria-hidden="true"><span>perde</span><span>fold</span><span>ganha</span></p>
        <Ruler label="Em fichas" value={chips(evChips)} at={place(evChips, spot.spot.potChips)} play={play} />
        <Ruler label="Em prêmio" value={prize(evPrize)} at={place(evPrize, spot.spot.potPrize)} play={play} />
      </div>
      {v.disagree && <p className="notice">Fichas e prêmio discordam aqui. Em torneio, siga o prêmio.</p>}

      <div className="why">{explain(spot, action).map((line) => <p key={line}>{line}</p>)}</div>
      {runout && <p className="hint" role="status">{over ? `${result(spot, runout)} Isso não muda a nota.` : 'A mão está correndo. O resultado não muda a nota.'}</p>}
      {unsaved && <p className="notice">O aparelho não deixou salvar esta resposta. Libere espaço para o progresso continuar.</p>}

      {range && <RangeGrid spot={spot} />}
      <div className="actions">
        <button className="secondary" aria-expanded={range} onClick={() => setRange(!range)}>{range ? 'Fechar range' : 'Ver range'}</button>
        <button className="primary" ref={next} onClick={onNext}>Próxima mão</button>
      </div>
    </section>
  );
}
