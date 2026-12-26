import type { PackTable } from '../../shared/pack.ts';
import { seatNames, type Moment } from '../../shared/table.ts';
import { effectiveStack } from '../../shared/tree.ts';
import { nodesFor, toSpot } from './draw.ts';
import type { Answer, Grade, Spot } from './types.ts';

const KEY = 'treinador.v1';
const DAMAGED_KEY = 'treinador.v1.danificado';
const APP = 'treinador-de-poker';
const GRADES: Grade[] = ['certo', 'imprecisao', 'erro', 'grave'];

export const MOMENT_NAMES: Record<Moment, string> = {
  inicio: 'Início', meio: 'Meio', perto: 'Perto da bolha', bolha: 'Bolha', itm: 'Dentro do ITM', final: 'Mesa final',
};
export const STACK_RANGES: { label: string; range: [number, number] }[] = [
  { label: 'Até 5bb', range: [0, 5] },
  { label: '5 a 10bb', range: [5, 10] },
  { label: '10 a 15bb', range: [10, 15] },
];

/** The file is not a progress file, or is damaged. Nothing was changed. */
export class ImportError extends Error {}

const count = (x: unknown) => Number.isInteger(x) && (x as number) >= 0;
const cost = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
function isAnswer(x: unknown): x is Answer {
  if (typeof x !== 'object' || x === null) return false;
  const a = x as Record<string, unknown>;
  return (
    count(a.at) && typeof a.tableId === 'string' && count(a.nodeId) && count(a.hand) && (a.hand as number) < 169 &&
    (a.action === 'fold' || a.action === 'allin') && GRADES.includes(a.grade as Grade) && cost(a.costPrize) && cost(a.costPct)
  );
}

export function loadProgress(): Answer[] {
  const raw = localStorage.getItem(KEY);
  if (raw === null) return [];
  try {
    const answers: unknown = JSON.parse(raw);
    if (Array.isArray(answers) && answers.every(isAnswer)) return answers;
  } catch {
    // handled below, together with "valid JSON, wrong content"
  }
  localStorage.setItem(DAMAGED_KEY, raw); // set aside instead of overwritten by the next answer
  localStorage.removeItem(KEY);
  return [];
}

/** False when the device refused to save (storage full or blocked). */
function save(answers: Answer[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(answers));
    return true;
  } catch {
    return false;
  }
}

export const addAnswer = (a: Answer): boolean => save([...loadProgress(), a]);

export const exportProgress = (): string => JSON.stringify({ app: APP, version: 1, answers: loadProgress() });

const identity = (a: Answer) => [a.at, a.tableId, a.nodeId, a.hand].join('|');

/** Adds the answers of an exported file to the ones already here. */
export function importProgress(json: string): { added: number } {
  let file: { app?: unknown; version?: unknown; answers?: unknown } | null;
  try {
    file = JSON.parse(json);
  } catch {
    throw new ImportError('Este arquivo não é um progresso do treinador.');
  }
  if (typeof file !== 'object' || file === null || file.app !== APP || !Array.isArray(file.answers)) {
    throw new ImportError('Este arquivo não é um progresso do treinador.');
  }
  if (file.version !== 1 || !file.answers.every(isAnswer)) throw new ImportError('O arquivo de progresso está danificado.');

  const here = loadProgress();
  const known = new Set(here.map(identity));
  const added = file.answers.filter((a) => !known.has(identity(a)) && known.add(identity(a)));
  const saved = save([...here, ...added].sort((a, b) => a.at - b.at));
  if (!saved) throw new ImportError('O aparelho não deixou salvar. Libere espaço e tente de novo.');
  return { added: added.length };
}

/** Situations answered wrong and not yet answered right, oldest first. */
export function mistakes(answers: Answer[], tables: PackTable[]): Spot[] {
  const open = new Map<string, Answer>();
  for (const a of answers) {
    const situation = [a.tableId, a.nodeId, a.hand].join('|');
    if (a.grade === 'certo') open.delete(situation);
    else if (a.grade !== 'imprecisao') open.set(situation, a);
  }
  const byId = new Map(tables.map((t) => [t.info.id, t]));
  return [...open.values()].flatMap((a) => {
    const table = byId.get(a.tableId);
    const spot = table?.spots.find((s) => s.nodeId === a.nodeId);
    return table && spot ? [toSpot(table, spot, a.hand, Math.random)] : []; // the scenario may have left the pack
  });
}

export interface Group {
  label: string;
  hands: number;
  /** Share answered "certo". */
  right: number;
  /** Buy-ins per hand. */
  averageCost: number;
}

function group(label: string, answers: Answer[]): Group {
  const hands = answers.length;
  return {
    label, hands,
    right: hands ? answers.filter((a) => a.grade === 'certo').length / hands : 0,
    averageCost: hands ? answers.reduce((sum, a) => sum + a.costPrize, 0) / hands : 0,
  };
}

export function summarize(answers: Answer[], tables: PackTable[]) {
  const byId = new Map(tables.map((t) => [t.info.id, t]));
  const known = answers.flatMap((a) => {
    const table = byId.get(a.tableId);
    const node = table && nodesFor(table)[a.nodeId];
    if (!table || !node) return [];
    const { stacks, moment } = table.info;
    const size = effectiveStack(stacks, node.seat, node.allIns);
    return [{
      a,
      position: seatNames(stacks.length)[node.seat],
      stack: STACK_RANGES.find(({ range }) => size > range[0] && size <= range[1])?.label ?? '',
      moment: MOMENT_NAMES[moment],
    }];
  });
  const by = (key: 'position' | 'stack' | 'moment', order: string[]) =>
    order.map((label) => group(label, known.filter((k) => k[key] === label).map((k) => k.a))).filter((g) => g.hands > 0);
  return {
    total: group('Total', answers),
    byPosition: by('position', seatNames(9)),
    byStack: by('stack', STACK_RANGES.map((r) => r.label)),
    byMoment: by('moment', Object.values(MOMENT_NAMES)),
  };
}
