import { CLASS_COMBOS, className } from '../../shared/cards.ts';
import { percent, prize } from '../logic/format.ts';
import { NEGLIGIBLE_PCT } from '../logic/grade.ts';
import type { Spot } from '../logic/types.ts';

/** The right play for every hand in this exact spot. */
export function RangeGrid({ spot }: { spot: Spot }) {
  const { evPrize, potPrize } = spot.spot;
  const ev = evPrize; // read once: each access unpacks the vector
  const play = spot.node.allIns.length > 0 ? 'call' : 'all-in';
  const kind = (h: number) => ((100 * Math.abs(ev[h])) / potPrize <= NEGLIGIBLE_PCT ? 'tanto faz' : ev[h] > 0 ? play : 'fold');
  const css: Record<string, string> = { 'tanto faz': 'either', fold: 'no' };
  let combos = 0;
  for (let h = 0; h < 169; h++) if (kind(h) === play) combos += CLASS_COMBOS[h];

  return (
    <div className="range">
      <p>
        {play === 'call' ? 'Call' : 'All-in'} com {percent(combos / 1326)} das mãos. A sua está marcada.
      </p>
      <table aria-label="Range da situação">
        <tbody>
          {Array.from({ length: 13 }, (_, row) => (
            <tr key={row}>
              {Array.from({ length: 13 }, (_, col) => {
                const h = row * 13 + col;
                const k = kind(h);
                return (
                  <td key={col} className={`${css[k] ?? 'yes'} ${h === spot.hand ? 'mine' : ''}`} aria-label={`${className(h)}: ${k}, ${prize(ev[h])}`} title={`${className(h)}: ${k} (${prize(ev[h])})`}>
                    {className(h)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="legend"><span className="yes">{play}</span><span className="either">tanto faz</span><span className="no">fold</span></p>
    </div>
  );
}
