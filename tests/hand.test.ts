import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { review, total } from '../src/app/logic/coach.ts';
import { SCENARIOS, act, begin, forced, winners, type Deal, type Solved, type State, type Tree } from '../src/app/logic/hand.ts';

const dir = new URL('../public/ruas/', import.meta.url);
const read = (f: string) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
const { files } = read('index.json') as { files: string[] };

test('the state follows bets, calls and streets', () => {
  const s = SCENARIOS['btn-bb-20'];
  const tree: Tree = 0;
  const deal: Deal = { h: 0, c: [0, 1], v: [2, 3], r: [4, 5], t: tree };
  let x = act(begin(s, deal), 0, 'X', 0, [ 'B', 195, tree ]);
  x = act(x, 1, 'B', 195, { q: 0, r: 0, o: [] });
  expect(x.bets).toEqual([0, 195]);
  x = act(x, 0, 'R', 546, { q: 0, r: 0, o: [] });
  x = act(x, 1, 'C', 0, { q: 0, r: 0, o: [] });
  expect(x).toMatchObject({ street: 4, pot: 590 + 2 * 546, bets: [0, 0], behind: [1234, 1234], end: null });
  expect(act(x, 0, 'F', 0, 0)).toMatchObject({ end: 'fold', folded: 0 });
});

test.each(files)('%s: every line can be played, adds up, and is explained', (file) => {
  const solved = read(file) as Solved;
  const scenario = SCENARIOS[solved.spot];
  expect(solved.gap).toBeLessThanOrEqual(0.31);
  expect(Math.abs(solved.mean[0] + solved.mean[1] - scenario.pot)).toBeLessThan(scenario.pot * 0.01);
  const chips = scenario.pot + 2 * scenario.behind;
  let decisions = 0;

  const follow = (s: State, d: Deal): void => {
    expect(total(s) + s.behind[0] + s.behind[1]).toBe(chips);
    expect(Math.min(...s.behind)).toBeGreaterThanOrEqual(0);
    if (s.end) {
      if (s.end !== 'rare') expect(winners(s, d, solved.flop)!.length).toBeGreaterThan(0);
      return;
    }
    const after = forced(s, d.h);
    if (after) return follow(after, d);
    const node = s.tree;
    if (!node || Array.isArray(node)) throw new Error('the hand stopped without an end');
    decisions++;
    expect(Math.abs(node.o.reduce((n, o) => n + o[3], 0) - 100)).toBeLessThanOrEqual(3);
    for (const o of node.o) {
      const r = review(s, node, d.h, o);
      const text = JSON.stringify(r.lines);
      expect(text).not.toMatch(/NaN|undefined|null|Infinity/);
      expect(r.cost).toBeGreaterThanOrEqual(0);
      if (o === r.best) expect(r.grade).toBe('certo');
      if (o[0] === 'F') expect(o[2]).toBe(0);
      follow(act(s, d.h, o[0], o[1], o[5]), d);
    }
  };
  for (const d of solved.hands) {
    expect(new Set([...d.c, ...d.v, ...d.r, ...solved.flop]).size).toBe(9);
    follow(begin(scenario, d), d);
  }
  expect(decisions).toBeGreaterThan(100);
});
