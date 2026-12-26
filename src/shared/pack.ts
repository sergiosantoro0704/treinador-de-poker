import { NUM_CLASSES } from './cards.ts';
import type { Moment, TableInfo } from './table.ts';

/** One decision worth asking about, with the answer for every hand. */
export interface PackSpot {
  nodeId: number;
  potChips: number;
  potPrize: number;
  /** Chance of winning that makes a call break even; NaN unless facing exactly one all-in. */
  needChips: number;
  needPrize: number;
  /** All-in minus fold. */
  evChips: Float32Array;
  evPrize: Float32Array;
  equity: Float32Array;
  allFold: Float32Array;
}

export interface PackTable {
  info: TableInfo;
  /** freq[nodeId][hand] = how often the hand goes all-in, 0..100. */
  freq: Uint8Array[];
  spots: PackSpot[];
}

/** public/packs/manifest.json: one pack file per moment of the tournament. */
export interface Manifest {
  version: string;
  files: { moment: Moment; path: string; tables: number; bytes: number }[];
}

export class PackError extends Error {}

const VECTORS = ['evChips', 'evPrize', 'equity', 'allFold'] as const;
const MAGIC = 0x314b5054; // "TPK1"
const N = NUM_CLASSES;
const MAX = 32767;

type SpotHeader = [nodeId: number, potChips: number, potPrize: number, needChips: number | null, needPrize: number | null, ...scales: number[]];
interface TableHeader {
  info: TableInfo;
  nodes: number;
  spots: SpotHeader[];
}

const orNull = (x: number) => (Number.isNaN(x) ? null : x);
const orNaN = (x: number | null) => x ?? NaN;
const pad = (n: number, to: number) => Math.ceil(n / to) * to;

/**
 * Layout: magic, total size, then per table a JSON header, one byte per hand for each
 * decision's strategy, and 16-bit numbers for the asked decisions, scaled per vector.
 */
export function encodePack(tables: PackTable[]): Uint8Array {
  const parts: Uint8Array[] = [];
  for (const t of tables) {
    const scales = t.spots.map((s) => VECTORS.map((v) => s[v].reduce((m, x) => Math.max(m, Math.abs(x)), 1e-9) / MAX));
    const header: TableHeader = {
      info: t.info,
      nodes: t.freq.length,
      spots: t.spots.map((s, i) => [s.nodeId, s.potChips, s.potPrize, orNull(s.needChips), orNull(s.needPrize), ...scales[i]]),
    };
    const json = new TextEncoder().encode(JSON.stringify(header));
    const strategyAt = 4 + json.length;
    const numbersAt = pad(strategyAt + t.freq.length * N, 2);
    const block = new Uint8Array(pad(numbersAt + t.spots.length * VECTORS.length * N * 2, 4));
    const view = new DataView(block.buffer);
    view.setUint32(0, json.length, true);
    block.set(json, 4);
    t.freq.forEach((f, i) => block.set(f, strategyAt + i * N));
    t.spots.forEach((s, i) =>
      VECTORS.forEach((v, k) =>
        s[v].forEach((x, h) => view.setInt16(numbersAt + ((i * VECTORS.length + k) * N + h) * 2, Math.round(x / scales[i][k]), true)),
      ),
    );
    parts.push(block);
  }
  const total = 8 + parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, total, true);
  let at = 8;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export function decodePack(buffer: ArrayBuffer): PackTable[] {
  const view = new DataView(buffer);
  if (buffer.byteLength < 8 || view.getUint32(0, true) !== MAGIC) throw new PackError('Not a scenario pack');
  if (view.getUint32(4, true) !== buffer.byteLength) throw new PackError('Scenario pack is incomplete');
  const tables: PackTable[] = [];
  for (let at = 8; at < buffer.byteLength; ) {
    const jsonLength = view.getUint32(at, true);
    const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, at + 4, jsonLength))) as TableHeader;
    const strategyAt = at + 4 + jsonLength;
    const numbersAt = at + pad(strategyAt - at + header.nodes * N, 2);
    const numbers = (spot: number, k: number, scale: number) =>
      Float32Array.from({ length: N }, (_, h) => view.getInt16(numbersAt + ((spot * VECTORS.length + k) * N + h) * 2, true) * scale);
    tables.push({
      info: header.info,
      freq: Array.from({ length: header.nodes }, (_, i) => new Uint8Array(buffer, strategyAt + i * N, N)),
      // Vectors are unpacked only when looked at: a phone never needs them all.
      spots: header.spots.map(([nodeId, potChips, potPrize, needChips, needPrize, ...scales], i) => ({
        nodeId, potChips, potPrize, needChips: orNaN(needChips), needPrize: orNaN(needPrize),
        get evChips() { return numbers(i, 0, scales[0]); },
        get evPrize() { return numbers(i, 1, scales[1]); },
        get equity() { return numbers(i, 2, scales[2]); },
        get allFold() { return numbers(i, 3, scales[3]); },
      })),
    });
    at += pad(numbersAt - at + header.spots.length * VECTORS.length * N * 2, 4);
  }
  return tables;
}
