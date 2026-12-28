import { useMemo } from 'react';
import { seatNames, type TableInfo } from '../../shared/table.ts';
import { prize, stack } from '../logic/format.ts';
import { odds } from '../logic/odds.ts';
import { piles } from '../logic/pile.ts';
import { MOMENT_NAMES } from '../logic/progress.ts';
import type { Runout } from '../logic/runout.ts';
import type { Street } from '../logic/streets.ts';
import type { Action, Spot } from '../logic/types.ts';
import { Felt, type Seat } from './Felt.tsx';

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
  street: Street;
  score: { hands: number; right: number };
  onExit: () => void;
}

export function TableView({ spot, action, runout, street, score, onExit }: Props) {
  const { info } = spot.table;
  const { seat: hero, allIns } = spot.node;
  const n = info.stacks.length;
  const names = seatNames(n);
  const heroIn = action === 'allin';
  const contested = runout !== null && runout.board.length > 0;
  const over = street === 6;
  const board = contested ? runout.board.slice(0, street) : [];
  const place = (seat: number) => (seat - hero + n) % n;

  // Everybody's chance, card by card. The board only grows, so its length says which street it is.
  const chance = useMemo(() => {
    if (!contested) return null;
    const players = [{ seat: hero, cards: spot.cards }, ...runout.villains];
    const share = odds(players.map((p) => p.cards), board, Math.random);
    return new Map(players.map((p, i) => [p.seat, share[i]]));
  }, [runout, board.length]);

  const stateOf = (i: number): string => {
    if (allIns.includes(i) || runout?.villains.some((v) => v.seat === i)) return 'all-in';
    if (i === hero) return action === 'fold' ? 'fold' : heroIn ? (allIns.length > 0 ? 'call' : 'all-in') : 'sua vez';
    if (i < hero || heroIn) return 'fold';
    return i === n - 1 ? 'blind 1bb' : i === n - 2 ? 'blind 0,5bb' : 'a falar';
  };

  const seats = info.stacks.map((s, i): Seat => {
    const state = stateOf(i);
    const villain = runout?.villains.find((v) => v.seat === i);
    return {
      place: place(i), name: names[i], stack: stack(s), state,
      look: state === 'fold' ? 'folded' : state === 'all-in' || state === 'call' ? 'in' : 'waiting',
      winner: over && runout?.winners.includes(i),
      cards: i === hero ? spot.cards : villain ? villain.cards : state === 'fold' ? undefined : 'back',
      chance: chance?.get(i),
    };
  });
  const chips = useMemo(() => piles(spot, action, runout), [spot, action, runout]);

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
      <Felt
        hand={`${info.id}-${spot.node.id}-${spot.cards.join()}-${score.hands - (action ? 1 : 0)}`}
        phase={action}
        seats={seats}
        button={place(Math.max(n - 3, 0)) /* heads-up, the small blind has it */}
        piles={chips.map((c) => ({
          key: c.key, place: place(c.seat), amount: c.amount, spot: c.place, pushed: c.pushed,
          gathered: c.to !== null && contested ? c.start : undefined,
          wonBy: c.to !== null && over ? place(c.to) : undefined,
          dim: c.place === 'home' && stateOf(c.seat) === 'fold',
        }))}
        board={board}
        slots={contested}
        label={contested ? undefined : `Pote ${stack(spot.spot.potChips)}`}
      />
    </section>
  );
}
