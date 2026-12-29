import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { Card } from '../../shared/cards.ts';
import { percent } from '../logic/format.ts';
import { CardBacks, Cards } from './Cards.tsx';
import { Chips } from './Chips.tsx';

/** Clockwise from the player, who sits at the bottom with room for the big cards. */
function seatAngle(place: number, n: number): number {
  if (place === 0) return 90;
  const gap = Math.max(360 / n, 58);
  return 90 + gap + (n > 2 ? ((place - 1) * (360 - 2 * gap)) / (n - 2) : 0);
}

/** Points on the table, from -1 to 1 each way, where 1 is the line the seats are on. */
type Point = [x: number, y: number];
const around = (place: number, n: number, reach: number, turn = 0): Point => {
  const a = ((seatAngle(place, n) + turn) * Math.PI) / 180;
  return [Math.cos(a) * reach, Math.sin(a) * reach];
};
const home = (place: number, n: number): Point => (place === 0 ? [0.6, 0.93] : n === 2 ? [0.42, -0.86] : around(place, n, 0.67));
const bet = (place: number, n: number): Point => (place === 0 ? [0, 0.3] : around(place, n, n === 2 ? 0.56 : 0.47));
const at = ([x, y]: Point, name = '') => ({ [`--${name}x`]: x, [`--${name}y`]: y });

/** Seats are counted clockwise from the player, who is place 0. */
export interface Seat {
  place: number;
  name: string;
  stack: string;
  state: string;
  look: 'waiting' | 'folded' | 'in';
  winner?: boolean;
  /** Face up, face down, or no cards left. */
  cards?: Card[] | 'back';
  /** Of winning the pot, once the cards are face up. */
  chance?: number;
}

export interface FeltPile {
  key: string;
  place: number;
  amount: number;
  spot: 'home' | 'bet' | 'pot';
  /** Moves there from beside the player, right away. */
  pushed?: boolean;
  /** All-in and called: goes in, then to the middle. */
  gathered?: 'home' | 'bet';
  /** Place of whoever took it. */
  wonBy?: number;
  dim?: boolean;
}

interface Props {
  seats: Seat[];
  piles: FeltPile[];
  /** Null when neither of the players shown has it. */
  button: number | null;
  board: Card[];
  /** Draw the five places for the board. */
  slots: boolean;
  label?: ReactNode;
  /** Changes with every new hand, so that everything is dealt again. */
  hand: string;
  /** The table changes size with this, and glides there instead of jumping. */
  phase: unknown;
}

export function Felt({ seats, piles, button, board, slots, label, hand, phase }: Props) {
  const n = seats.length;
  const felt = useRef<HTMLDivElement>(null);
  const height = useRef(0);
  const glide = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    const el = felt.current!;
    glide.current?.cancel();
    const before = height.current;
    height.current = el.offsetHeight;
    if (!before || before === height.current || !el.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    glide.current = el.animate([{ height: `${before}px` }, { height: `${height.current}px` }], { duration: 380, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
  }, [phase]);

  return (
    <div className="felt" ref={felt}>
      <div className="rail" aria-hidden="true"><div className="cloth" /></div>
      <div className="hand" key={hand}>
        {button !== null && <span className="button" aria-hidden="true" style={at(button === 0 ? [-0.6, 0.86] : n === 2 ? [-0.36, -0.84] : around(button, n, 0.8, 15)) as CSSProperties}>D</span>}
        {piles.map((c) => {
          const [h, b] = [home(c.place, n), bet(c.place, n)];
          const end = c.wonBy !== undefined ? home(c.wonBy, n) : c.spot === 'home' ? h : b;
          const style = { ...at(end), ...at(c.gathered === 'home' ? h : b, 's'), ...at(h, 'h'), ...at(b, 'b'), '--i': c.place, '--side': c.place === 0 ? -1 : 1 } as CSSProperties;
          const how = c.wonBy !== undefined ? 'won' : c.gathered ? 'pooled gathering' : c.spot === 'pot' ? 'pooled' : c.pushed ? 'push' : '';
          return <span key={c.key} className={`pile ${how} ${c.dim ? 'out' : ''}`} style={style}><Chips amount={c.amount} /></span>;
        })}
        <div className="middle">
          {slots && (
            <div className="board">
              {[0, 1, 2, 3, 4].map((i) => <span key={i} className="slot" />)}
              {board.length > 0 && <Cards cards={board} label="Mesa" />}
            </div>
          )}
          {label && <span className="pot">{label}</span>}
        </div>
        {seats.map((s) => (
          <div
            key={s.place}
            className={`seat ${s.place === 0 ? 'hero' : ''} ${s.look} ${s.state === 'sua vez' ? 'turn' : ''} ${s.winner ? 'winner' : ''}`}
            style={at(around(s.place, n, 1)) as CSSProperties}
            role="group"
            aria-label={`${s.name}, ${s.stack}, ${s.state}`}
          >
            {s.cards === 'back' && <CardBacks />}
            {Array.isArray(s.cards) && <Cards cards={s.cards} label={s.place === 0 ? 'Sua mão' : `Mão do ${s.name}`} />}
            <span className="plate">
              <b>{s.name}</b>
              <span>{s.stack}</span>
            </span>
            <span className="state">{s.state}{s.chance !== undefined && s.place !== 0 && <b> {percent(s.chance)}</b>}</span>
            {s.chance !== undefined && s.place === 0 && <span className="chance">{percent(s.chance)}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
