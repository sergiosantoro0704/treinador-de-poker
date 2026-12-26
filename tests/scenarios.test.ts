import { expect, test } from 'vitest';
import { makeScenarios } from '../src/calc/scenarios.ts';
import { decisionNodes, isAskable } from '../src/shared/tree.ts';

const all = makeScenarios(1);
const of = (m: string) => all.filter((t) => t.moment === m);

test('300 different tables, split between the moments of a tournament', () => {
  expect(all.length).toBe(300);
  expect(new Set(all.map((t) => t.id)).size).toBe(300);
  expect(new Set(all.map((t) => String(t.stacks))).size).toBe(300);
  expect(['inicio', 'meio', 'perto', 'bolha', 'itm', 'final'].map((m) => of(m).length)).toEqual([40, 50, 50, 50, 50, 60]);
});

test('the same seed gives the same tables', () => {
  expect(makeScenarios(1)).toEqual(all);
  expect(makeScenarios(2)).not.toEqual(all);
});

test('every table has short-stack decisions to ask about', () => {
  for (const t of all) {
    const nodes = decisionNodes(t.stacks.length);
    expect(nodes.filter((d) => isAskable(t.stacks, d)).length / nodes.length).toBeGreaterThanOrEqual(0.2);
    expect(Math.min(...t.stacks)).toBeGreaterThanOrEqual(2);
  }
});

test('table sizes', () => {
  expect(new Set(of('final').map((t) => t.stacks.length))).toEqual(new Set([2, 3, 4, 5, 6, 7, 8, 9]));
  for (const t of all.filter((x) => x.moment !== 'final')) expect(t.stacks.length).toBeGreaterThanOrEqual(6);
  for (const t of all) expect(t.stacks.length).toBeLessThanOrEqual(9);
});

test('players left match the moment', () => {
  for (const t of all) {
    const paid = t.prizes.length;
    expect([45, 90, 180, 360, 1000]).toContain(t.entrants);
    expect(t.otherStacks.length).toBe(t.playersLeft - t.stacks.length);
    if (t.moment === 'final') expect(t.playersLeft).toBe(t.stacks.length);
    else expect(t.playersLeft).toBeGreaterThan(t.stacks.length);
    if (t.moment === 'bolha') expect(t.playersLeft).toBe(paid + 1);
    if (t.moment === 'itm') expect(t.playersLeft).toBeLessThanOrEqual(paid);
    if (t.moment === 'perto') {
      expect(t.playersLeft).toBeGreaterThan(paid + 1);
      expect(t.playersLeft).toBeLessThanOrEqual(1.4 * paid);
    }
    if (t.moment === 'inicio') expect(t.playersLeft).toBeGreaterThan(0.75 * t.entrants);
    if (t.moment === 'meio') expect(t.playersLeft).toBeGreaterThan(1.4 * paid);
  }
});
