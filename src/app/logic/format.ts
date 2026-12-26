const number = (x: number, digits: number) =>
  Math.abs(x).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const sign = (x: number) => (x > 0 ? '+' : '−');

/** Value in buy-ins. */
export function prize(x: number): string {
  const size = Math.abs(x);
  if (size < 0.0005) return '0';
  return `${sign(x)}${number(x, size < 0.0095 ? 3 : 2)} ${size >= 2 ? 'buy-ins' : 'buy-in'}`;
}

/** Value in big blinds. */
export function chips(x: number): string {
  const size = Math.abs(x);
  if (size < 0.005) return '0';
  return `${sign(x)}${number(x, size < 0.095 ? 2 : 1)}bb`;
}

/** A stack or a pot, without sign: 9,5bb. */
export const stack = (x: number): string => `${x.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}bb`;

export function percent(x: number, digits = 0): string {
  if (digits === 0 && x > 0 && x < 0.01) return 'menos de 1%';
  if (digits === 0 && x < 1 && x > 0.99) return 'mais de 99%';
  return `${number(100 * x, digits)}%`;
}
