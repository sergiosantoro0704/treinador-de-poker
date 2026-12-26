import type { Card } from '../../shared/cards.ts';
import type { PackSpot, PackTable } from '../../shared/pack.ts';
import type { DecisionNode } from '../../shared/tree.ts';

export type Action = 'fold' | 'allin';
export type Grade = 'certo' | 'imprecisao' | 'erro' | 'grave';

/** One question: a decision at a table, with the hand that was dealt. */
export interface Spot {
  table: PackTable;
  spot: PackSpot;
  node: DecisionNode;
  hand: number;
  cards: [Card, Card];
}

export interface Answer {
  at: number;
  tableId: string;
  nodeId: number;
  hand: number;
  action: Action;
  grade: Grade;
  costPrize: number;
  costPct: number;
}
