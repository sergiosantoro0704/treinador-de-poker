import type { Card } from '../../shared/cards.ts';
import { rank7 } from '../../shared/handrank.ts';

/** Whole hands solved from the flop to the river, as written by street/src/main.rs. Amounts in 1/100 bb. */
export type Code = 'F' | 'X' | 'C' | 'B' | 'R' | 'A';
/**
 * Action, total put in on this street, value, how often this hand does it (%), how often the
 * whole range does (%), what follows (null when hardly ever played), how often the opponent folds (%).
 */
export type Option = [code: Code, amount: number, ev: number, freq: number, often: number, next: Tree | null, folds?: number];
export interface Decision {
  /** Chance of winning, in %: with this hand, and with all the hands the player would have here. */
  q: number;
  r: number;
  o: Option[];
}
/** The end, a move of the opponent, or a decision of the player. */
export type Tree = 0 | [code: Code, amount: number, next: Tree] | Decision;
/** 0 speaks first after the flop. */
export type Seat = 0 | 1;
export interface Deal {
  h: Seat;
  c: [Card, Card];
  v: [Card, Card];
  /** Turn and river. */
  r: [Card, Card];
  t: Tree;
}
export interface Solved {
  spot: string;
  flop: [Card, Card, Card];
  gap: number;
  mean: [number, number];
  hands: Deal[];
}

export interface Scenario {
  name: string;
  story: string;
  seats: [string, string];
  pot: number;
  behind: number;
  /** The seat with the dealer button, when it is one of the two. */
  button: Seat | null;
}
/** The same as in street/src/spots.rs. */
export const SCENARIOS: Record<string, Scenario> = {
  'btn-bb-30': { name: 'BTN contra BB, 30bb', story: 'BTN abriu 2,2bb e o BB pagou.', seats: ['BB', 'BTN'], pot: 590, behind: 2780, button: 1 },
  'btn-bb-20': { name: 'BTN contra BB, 20bb', story: 'BTN abriu 2,2bb e o BB pagou.', seats: ['BB', 'BTN'], pot: 590, behind: 1780, button: 1 },
  'co-bb-40': { name: 'CO contra BB, 40bb', story: 'CO abriu 2,2bb e o BB pagou.', seats: ['BB', 'CO'], pot: 590, behind: 3780, button: null },
  '3bet-40': { name: 'Pote de 3-bet, 40bb', story: 'BTN abriu 2,2bb, o BB deu 3-bet para 8bb e o BTN pagou.', seats: ['BB', 'BTN'], pot: 1750, behind: 3200, button: 1 },
};

export interface State {
  tree: Tree | null;
  /** Cards on the board. */
  street: 3 | 4 | 5;
  /** Already in the middle, without the bets of this street. */
  pot: number;
  bets: [number, number];
  behind: [number, number];
  checked: boolean;
  last: [Code | null, Code | null];
  end: 'fold' | 'showdown' | 'rare' | null;
  folded: Seat | null;
}

export const begin = (s: Scenario, d: Deal): State => ({
  tree: d.t, street: 3, pot: s.pot, bets: [0, 0], behind: [s.behind, s.behind], checked: false, last: [null, null], end: null, folded: null,
});

export function act(s: State, who: Seat, code: Code, amount: number, next: Tree | null): State {
  const other = (1 - who) as Seat;
  const out: State = { ...s, tree: next, bets: [...s.bets], behind: [...s.behind], last: [...s.last] };
  out.last[who] = code;
  if (code === 'F') return { ...out, end: 'fold', folded: who };

  const pay = code === 'X' ? 0 : (code === 'C' ? s.bets[other] : amount) - s.bets[who];
  out.bets[who] += pay;
  out.behind[who] -= pay;
  const closes = code === 'C' || (code === 'X' && s.checked);
  if (next === null) out.end = 'rare';
  else if (closes && next === 0) out.end = 'showdown';
  if (!closes) return { ...out, checked: code === 'X' };

  out.pot += out.bets[0] + out.bets[1];
  out.bets = [0, 0];
  out.checked = false;
  if (!out.end) {
    out.street = (s.street + 1) as State['street'];
    out.last = [null, null];
  }
  return out;
}

/** The next move, when the player has nothing to choose: the opponent's, or the only one there is. */
export function forced(s: State, hero: Seat): State | null {
  if (s.end || !s.tree) return null;
  if (Array.isArray(s.tree)) return act(s, (1 - hero) as Seat, ...s.tree);
  if (s.tree.o.length > 1) return null;
  const [code, amount, , , , next] = s.tree.o[0];
  return act(s, hero, code, amount, next);
}

/** Who takes the pot, or null when the hand stopped before that. */
export function winners(s: State, d: Deal, flop: Card[]): Seat[] | null {
  if (s.end === 'fold') return [(1 - s.folded!) as Seat];
  if (s.end !== 'showdown') return null;
  const board = [...flop, ...d.r];
  const mine = rank7([...d.c, ...board]), his = rank7([...d.v, ...board]);
  return mine === his ? [0, 1] : [(mine > his ? d.h : 1 - d.h) as Seat];
}

/** Hands from a different flop each time; a flop is only fetched when its turn comes. */
export async function handDealer(rnd: () => number): Promise<() => Promise<{ solved: Solved; deal: Deal }>> {
  const get = async (path: string) => {
    const r = await fetch(`${import.meta.env.BASE_URL}ruas/${path}`);
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.json();
  };
  const { files } = (await get('index.json')) as { files: string[] };
  const kept = new Map<string, Solved>();
  let previous = '';
  return async () => {
    const others = files.filter((f) => f !== previous);
    const file = others.length > 0 ? others[Math.floor(rnd() * others.length)] : files[0];
    const solved = kept.get(file) ?? ((await get(file)) as Solved);
    kept.set(file, solved);
    previous = file;
    return { solved, deal: solved.hands[Math.floor(rnd() * solved.hands.length)] };
  };
}
