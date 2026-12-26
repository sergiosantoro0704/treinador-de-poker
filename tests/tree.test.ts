import { expect, test } from 'vitest';
import { decisionNodes, effectiveStack, findNode, isAskable } from '../src/shared/tree.ts';
import { seatNames } from '../src/shared/table.ts';

test('counts the decisions at the table', () => {
  expect(decisionNodes(9).length).toBe(128);
  expect(decisionNodes(2)).toEqual([
    { id: 0, seat: 0, allIns: [] },
    { id: 1, seat: 1, allIns: [0] },
  ]);
});

test('ids follow the list, and nobody acts with three players already all-in', () => {
  decisionNodes(9).forEach((node, i) => {
    expect(node.id).toBe(i);
    expect(node.allIns.length).toBeLessThan(3);
    expect(node.allIns.every((s) => s < node.seat)).toBe(true);
  });
});

test('the big blind has nothing to decide when everybody folds', () => {
  expect(() => findNode(decisionNodes(6), 5, [])).toThrow();
  expect(findNode(decisionNodes(6), 5, [1, 3]).allIns).toEqual([1, 3]);
});

test('names the seats', () => {
  expect(seatNames(6)).toEqual(['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
  expect(seatNames(2)).toEqual(['SB', 'BB']);
  for (let n = 2; n <= 9; n++) {
    expect(seatNames(n).length).toBe(n);
    expect(new Set(seatNames(n)).size).toBe(n);
  }
});

test('effective stack in the example from the design', () => {
  const stacks = [21, 9, 34, 22, 6, 14];
  const nodes = decisionNodes(6);
  expect(effectiveStack(stacks, 5, [3])).toBe(14);
  expect(isAskable(stacks, findNode(nodes, 5, [3]))).toBe(true);
  expect(effectiveStack(stacks, 2, [])).toBe(22);
  expect(isAskable(stacks, findNode(nodes, 2, []))).toBe(false);
});

test('a decision after a deep all-in is not asked', () => {
  // UTG (21) shoved with the 34bb player still to act: not a short-stack spot.
  const nodes = decisionNodes(6);
  expect(isAskable([21, 9, 34, 22, 6, 14], findNode(nodes, 5, [0]))).toBe(false);
});
