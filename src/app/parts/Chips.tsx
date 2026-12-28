import { memo } from 'react';
import { columns } from '../logic/pile.ts';

const RX = 14, RY = 6.2, THICK = 3.7;
const SPOTS = 6, SPOT = 27; // edge spots per chip, and the width of each in degrees

const COLOUR: Record<number, [base: string, spot: string]> = {
  100: ['#2a3146', '#f6c445'],
  25: ['#1d9a74', '#fdfdfb'],
  5: ['#e8582f', '#fdfdfb'],
  1: ['#f6c445', '#fdfdfb'],
  0.5: ['#7d54cc', '#fdfdfb'],
};

const at = (deg: number, r = 1): [number, number] => [RX * r * Math.cos((deg * Math.PI) / 180), RY * r * Math.sin((deg * Math.PI) / 180)];
const p = ([x, y]: [number, number], dy = 0) => `${x.toFixed(2)} ${(y + dy).toFixed(2)}`;
const arc = (r: number, sweep: 0 | 1) => `A${RX * r} ${RY * r} 0 0 ${sweep} `;

/** The visible half of the edge, from the top rim down. */
const EDGE = `M${-RX} 0${arc(1, 0)}${RX} 0v${THICK}${arc(1, 1)}${-RX} ${THICK}z`;

function edgeSpots(turn: number): string {
  let d = '';
  for (let i = 0; i < SPOTS; i++) {
    const a = (turn + (i * 360) / SPOTS) % 360;
    const from = a > 360 - SPOT ? 0 : a, to = Math.min(180, a > 360 - SPOT ? a + SPOT - 360 : a + SPOT);
    if (from < to) d += `M${p(at(from))}${arc(1, 1)}${p(at(to))}v${THICK}${arc(1, 0)}${p(at(from), THICK)}z`;
  }
  return d;
}

function faceSpots(turn: number): string {
  let d = '';
  for (let i = 0; i < SPOTS; i++) {
    const a = turn + (i * 360) / SPOTS, b = a + SPOT;
    d += `M${p(at(a))}${arc(1, 1)}${p(at(b))}L${p(at(b, 0.72))}${arc(0.72, 0)}${p(at(a, 0.72))}z`;
  }
  return d;
}

/** Where each column stands: the big values behind, the small ones in front. */
const PLACES: [number, number][][] = [
  [],
  [[0, 0]],
  [[-0.53, 0], [0.53, 0]],
  [[-0.53, -0.5], [0.53, -0.5], [0, 0.5]],
  [[-0.53, -0.5], [0.53, -0.5], [-0.53, 0.5], [0.53, 0.5]],
];

/** Chips seen from a chair at the table. One em is the width of one chip. */
export const ChipStack = memo(function ChipStack({ cols }: { cols: number[][] }) {
  const places = PLACES[Math.min(cols.length, 4)].map(([x, y]) => [x * 2 * RX, y * 2 * RY]);
  const half = Math.max(...places.map(([x]) => Math.abs(x))) + RX + 3;
  const top = Math.min(...places.map(([, y], c) => y - cols[c].length * THICK)) - RY - 1;
  const bottom = Math.max(...places.map(([, y]) => y)) + RY + 3;
  return (
    <svg className="chips" aria-hidden="true" viewBox={`${-half} ${top} ${2 * half} ${bottom - top}`} style={{ width: `${(2 * half) / (2 * RX)}em` }}>
      {places.map(([x, y], c) => <ellipse key={c} cx={x + 2} cy={y + 1.6} rx={RX + 0.8} ry={RY + 0.8} fill="#040c1c" opacity="0.42" />)}
      {places.map(([x, y], c) => {
        const col = cols[c];
        return (
          <g key={c} transform={`translate(${x} ${y})`}>
            {col.map((value, i) => {
              const [base, spot] = COLOUR[value];
              const turn = (i * 47 + c * 31 + 8) % 60; // each chip lies its own way, and always the same one
              const shift = (((i * 7 + c * 3) % 5) - 2) * 0.28;
              return (
                <g key={i} transform={`translate(${shift} ${-(i + 1) * THICK})`}>
                  <path d={EDGE} fill={base} stroke="#0a1224" strokeOpacity="0.6" strokeWidth="0.7" />
                  <path d={edgeSpots(turn)} fill={spot} />
                  <path d={EDGE} fill="url(#chip-edge)" />
                  {i === col.length - 1 && (
                    <>
                      <ellipse rx={RX} ry={RY} fill={base} />
                      <path d={faceSpots(turn)} fill={spot} />
                      <ellipse rx={RX * 0.66} ry={RY * 0.66} fill={base} stroke="#0a1224" strokeOpacity="0.45" strokeWidth="0.8" />
                      <ellipse rx={RX} ry={RY} fill="url(#chip-face)" stroke="#fff" strokeOpacity="0.35" strokeWidth="0.4" />
                    </>
                  )}
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
});

export const Chips = memo(function Chips({ amount }: { amount: number }) {
  return <ChipStack cols={columns(amount)} />;
});

/** The light on the chips, shared by all of them. Rendered once. */
export function ChipLight() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <linearGradient id="chip-edge" x1="0" x2="1">
        <stop offset="0" stopColor="#0a1224" stopOpacity="0.3" />
        <stop offset="0.3" stopColor="#fff" stopOpacity="0.28" />
        <stop offset="0.55" stopColor="#0a1224" stopOpacity="0" />
        <stop offset="1" stopColor="#0a1224" stopOpacity="0.5" />
      </linearGradient>
      <linearGradient id="chip-face" x1="0.2" x2="0.7" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity="0.38" />
        <stop offset="0.6" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
    </svg>
  );
}
