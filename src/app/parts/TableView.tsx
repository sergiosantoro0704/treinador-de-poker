import type { CSSProperties } from 'react';
import { seatNames, type TableInfo } from '../../shared/table.ts';
import { prize, stack } from '../logic/format.ts';
import { MOMENT_NAMES } from '../logic/progress.ts';
import type { Runout } from '../logic/runout.ts';
import type { Action, Spot } from '../logic/types.ts';
import { Cards } from './Cards.tsx';

/** Clockwise from the player, who sits at the bottom with room for the big cards. */
function seatAngle(place: number, n: number): number {
  if (place === 0) return 90;
  const gap = Math.max(360 / n, 58);
  return 90 + gap + (n > 2 ? ((place - 1) * (360 - 2 * gap)) / (n - 2) : 0);
}

/** How far the money is, in one sentence. */
function distance({ playersLeft, prizes }: TableInfo): string {
  const out = playersLeft - prizes.length;
  if (out > 1) return `Faltam ${out} caírem para o ITM`;
  if (out === 1) return 'Falta 1 cair para o ITM';
  return `Já no ITM: cair agora paga ${prize(prizes[playersLeft - 1]).slice(1)}`;
}

interface Props {
  spot: Spot;
  action: Action | null;
  runout: Runout | null;
  score: { hands: number; right: number };
  onExit: () => void;
}

export function TableView({ spot, action, runout, score, onExit }: Props) {
  const { info } = spot.table;
  const { seat: hero, allIns } = spot.node;
  const n = info.stacks.length;
  const names = seatNames(n);
  const heroIn = action === 'allin';

  const stateOf = (i: number): string => {
    if (allIns.includes(i) || runout?.villains.some((v) => v.seat === i)) return 'all-in';
    if (i === hero) return action === 'fold' ? 'fold' : heroIn ? (allIns.length > 0 ? 'call' : 'all-in') : 'sua vez';
    if (i < hero || heroIn) return 'fold';
    return i === n - 1 ? 'blind 1bb' : i === n - 2 ? 'blind 0,5bb' : 'a falar';
  };

  return (
    <section className="table-area" aria-label="Mesa">
      <header>
        <div className="situation">
          <h1>{MOMENT_NAMES[info.moment]}</h1>
          <p>
            <strong>{info.playersLeft} vivos, {info.prizes.length} pagos</strong>
            <br />
            {distance(info)}
          </p>
        </div>
        <button className="link" onClick={onExit}>Sair</button>
      </header>
      <p className="facts">
        Blinds 0,5/1bb, ante {info.ante}bb. Prêmio do 1º: {prize(info.prizes[0]).slice(1)}.
        {score.hands > 0 && <span> Nesta sessão: {score.right} de {score.hands} certas.</span>}
      </p>

      <div className="felt">
        <div className="middle">
          {runout && runout.board.length > 0 ? (
            <Cards cards={runout.board} label="Mesa" />
          ) : (
            <span className="pot">Pote {stack(spot.spot.potChips)}</span>
          )}
        </div>
        {info.stacks.map((s, i) => {
          const angle = (seatAngle((i - hero + n) % n, n) * Math.PI) / 180;
          const state = stateOf(i);
          const villain = runout?.villains.find((v) => v.seat === i);
          const style = { '--x': Math.cos(angle), '--y': Math.sin(angle) } as CSSProperties;
          return (
            <div
              key={i}
              className={`seat ${i === hero ? 'hero' : ''} ${state === 'fold' ? 'folded' : ''} ${state === 'all-in' || state === 'call' ? 'in' : ''} ${runout?.winners.includes(i) ? 'winner' : ''}`}
              style={style}
              role="group"
              aria-label={`${names[i]}, ${stack(s)}, ${state}`}
            >
              {i === hero && <Cards cards={spot.cards} label="Sua mão" />}
              {villain && <Cards cards={villain.cards} label={`Mão do ${names[i]}`} />}
              <span className="plate">
                <b>{names[i]}</b>
                <span>{stack(s)}</span>
              </span>
              <span className="state">{state}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
