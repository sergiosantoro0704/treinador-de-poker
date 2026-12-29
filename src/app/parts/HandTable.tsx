import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { total } from '../logic/coach.ts';
import { stack } from '../logic/format.ts';
import type { Code, Deal, Scenario, Seat, State } from '../logic/hand.ts';
import { made } from '../logic/made.ts';
import type { Card as CardId } from '../../shared/cards.ts';
import { Card, CardBacks, cardLabel } from './Cards.tsx';
import { Chips } from './Chips.tsx';

const DONE: Record<Code, string> = { F: 'fold', X: 'check', C: 'call', B: 'aposta', R: 'raise', A: 'all-in' };
export const still = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The end of a hand, in the order it happens. */
const OPEN = 0, SHOWN = 1, PAID = 2; // cards still coming; winning cards marked, pot on its way; pot in the winner's stack
const FLIGHT = 750;

/** An amount that runs to its new value. */
function Amount({ of }: { of: number }) {
  const [now, setNow] = useState(of);
  const last = useRef(of);
  useEffect(() => {
    const from = last.current;
    last.current = of;
    if (of <= from || still()) return setNow(of);
    const t0 = performance.now();
    let frame = requestAnimationFrame(function step(t) {
      const p = Math.min(1, Math.max(0, (t - t0) / 450));
      setNow(from + (of - from) * p);
      if (p < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [of]);
  return <>{stack(now / 100)}</>;
}

interface Props {
  scenario: Scenario;
  state: State;
  deal: Deal;
  board: CardId[];
  /** The player has to choose now. */
  turn: boolean;
  /** Nothing left to play or read. */
  over: boolean;
  /** Who takes the pot; null while playing, or when the hand stops before that. */
  won: Seat[] | null;
}

/** Two players, seen from the player's own chair. */
export function HandTable({ scenario, state, deal, board, turn, over, won }: Props) {
  const hero = deal.h, foe = (1 - hero) as Seat;
  const root = useRef<HTMLDivElement>(null);
  const onBoard = useRef(0);
  const [stage, setStage] = useState(OPEN);

  useLayoutEffect(() => {
    if (!over || !won) return setStage(OPEN);
    if (still() || !root.current?.animate) return setStage(PAID);
    const fresh = board.length - onBoard.current;
    const wait = fresh > 0 ? 600 + fresh * 450 : state.end === 'showdown' ? 750 : 250;
    const timers = [setTimeout(() => setStage(SHOWN), wait), setTimeout(() => setStage(PAID), wait + FLIGHT)];
    return () => timers.forEach(clearTimeout);
  }, [over]);
  useLayoutEffect(() => void (onBoard.current = board.length), [board.length]);
  useLayoutEffect(() => {
    if (stage !== SHOWN) return;
    for (const pile of root.current!.querySelectorAll<HTMLElement>('[data-to]')) {
      const a = pile.getBoundingClientRect(), b = root.current!.querySelector(`.${pile.dataset.to} .stack`)!.getBoundingClientRect();
      const to = `${b.left - a.left + (b.width ? (b.width - a.width) / 2 : 0)}px ${b.bottom - a.bottom}px`;
      pile.animate([{ translate: '0 0' }, { translate: to }], { duration: FLIGHT - 230, delay: 200, easing: 'cubic-bezier(0.5, 0, 0.2, 1)', fill: 'forwards' });
    }
  }, [stage]);

  const showdown = over && state.end === 'showdown';
  const hands = useMemo(() => (showdown ? [0, 1].map((s) => made(s === hero ? deal.c : deal.v, board)) : null), [showdown, deal]);
  const best = hands && won ? new Set(won.flatMap((s) => hands[s].five)) : null;
  const mark = (c: CardId) => (best && stage >= SHOWN ? (best.has(c) ? 'counts' : 'spare') : '');
  const side = (s: Seat) => (s === hero ? 'me' : 'foe');
  const pot = total(state);
  // A bet nobody called goes back to its owner: it is in the stack, not in what was won.
  const taken = pot - Math.abs(state.bets[0] - state.bets[1]);

  const seat = (s: Seat) => {
    const cards = s === hero ? deal.c : over ? deal.v : null;
    const paid = stage === PAID && !!won?.includes(s);
    const amount = state.behind[s] + (paid ? pot / won!.length : 0);
    const last = state.last[s];
    const note = hands && stage >= SHOWN ? hands[s].name : last ? DONE[last] : '';
    const look = `${side(s)} ${state.folded === s ? 'folded' : ''} ${paid ? 'paid' : ''} ${s === hero && turn ? 'turn' : ''}`;
    return (
      <div className={`chair ${look}`} role="group" aria-label={`${scenario.seats[s]}, ${stack(amount / 100)}${note && `, ${note}`}`}>
        <div className="spot">
          {cards ? (
            <span className="cards" role="img" aria-label={`${s === hero ? 'Sua mão' : `Mão do ${scenario.seats[s]}`}: ${cards.map(cardLabel).join(', ')}`}>
              {cards.map((c) => <Card key={c} card={c} mark={mark(c)} />)}
            </span>
          ) : <CardBacks />}
          <span className="stack">{amount > 0 && <Chips amount={amount / 100} />}</span>
        </div>
        <div className="plate"><b>{scenario.seats[s]}</b> <span><Amount of={amount} /></span>{note && <small>{note}</small>}</div>
      </div>
    );
  };
  const bet = (s: Seat) => (
    <div className="bet">
      {state.bets[s] > 0 && stage < PAID && (
        <>
          <span data-to={won ? side(won[0]) : undefined}><Chips amount={state.bets[s] / 100} /></span>
          {stage < SHOWN && <b>{stack(state.bets[s] / 100)}</b>}
        </>
      )}
    </div>
  );

  return (
    <div className="hand-table" ref={root}>
      <div className="far-rail" aria-hidden="true"><div className="baize" /></div>
      {seat(foe)}
      <div className="centre">
        {bet(foe)}
        <div className={`board ${over ? 'last' : ''}`} role="img" aria-label={`Mesa: ${board.map(cardLabel).join(', ')}`}>
          {board.map((c) => <Card key={c} card={c} mark={mark(c)} />)}
        </div>
        {stage === PAID && won ? (
          <p className={`result ${won.length === 1 && won[0] === hero ? 'mine' : ''}`} role="status">
            {won.length > 1 ? 'Empate' : `${won[0] === hero ? 'Você' : scenario.seats[foe]} levou ${stack(taken / 100)}`}
          </p>
        ) : (
          <div className="pot">
            <span className="heap">{(won ?? [hero]).map((s) => <span key={s} data-to={won ? side(s) : undefined}><Chips amount={state.pot / 100} /></span>)}</span>
            <b className={stage >= SHOWN ? 'gone' : ''}>Pote {stack(pot / 100)}</b>
          </div>
        )}
        {bet(hero)}
      </div>
      {seat(hero)}
    </div>
  );
}
