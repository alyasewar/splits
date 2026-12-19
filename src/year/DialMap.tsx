import { useMemo, useState } from 'react';
import { arc } from '../day/Dials';
import type { Activity } from '../lib/types';
import { DOW } from '../lib/wrap';
import { weekGrid } from '../lib/year';

// From a dim ember to white heat, so more always reads as brighter on the dark face.
const HEAT = ['#1d1b1c', '#4a1c0e', '#8a2a0c', '#d8430f', '#ff8a2b', '#ffd88a'];
const PARTS: Array<[string, number, number]> = [['Early', 4, 9], ['Morning', 9, 12], ['Afternoon', 12, 17], ['Evening', 17, 21], ['Night', 21, 28]];
const h2 = (h: number) => `${String(h % 24).padStart(2, '0')}:00`;

/** When you move: the hours go round like a clock, and each ring is a weekday. */
export function DialMap({ acts }: { acts: Activity[] }) {
  const { grid, best } = useMemo(() => weekGrid(acts), [acts]);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const [hoverDow, setHoverDow] = useState<number | null>(null);
  const [d, h] = hover ?? [best.dow, best.hour];
  const byHour = grid[0].map((_, k) => grid.reduce((s, r) => s + r[k], 0)), byDay = grid.map((r) => r.reduce((a, b) => a + b, 0));
  const parts = PARTS.map(([name, a, b]) => ({ name, when: `${h2(a)} to ${h2(b)}`, n: Array.from({ length: b - a }, (_, k) => byHour[(a + k) % 24]).reduce((x, y) => x + y, 0) }));
  const most = Math.max(...parts.map((p) => p.n)), dayMost = Math.max(...byDay);
  const level = (n: number) => (n ? 1 + Math.min(4, Math.floor((n / best.n) * 4.999)) : 0);
  return (
    <section className="when">
      <svg viewBox="0 0 560 560" onPointerLeave={() => setHover(null)} role="img" aria-label={`Sessions by weekday and hour. Most start on ${DOW[best.dow]} at ${h2(best.hour)}. Totals are listed beside the dial.`}>
        <circle cx="280" cy="280" r="280" fill="#0d0c0d" />
        {grid.map((row, dow) => row.map((n, hour) => {
          const on = dow === d && hour === h;
          const dim = hoverDow !== null && hoverDow !== dow;
          return <path key={`${dow}-${hour}`} d={arc(280, 94 + dow * 21, hour * 15 + 1.1, hour * 15 + 13.9)} fill="none" stroke={on ? '#fff' : HEAT[level(n)]} strokeWidth={on ? 20 : hoverDow === dow && n ? 19 : 17} opacity={dim ? 0.25 : 1} className="dm-arc" onPointerEnter={() => setHover([dow, hour])} onPointerDown={() => setHover([dow, hour])} />;
        }))}
        {Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return <text key={i} x={280 + 250 * Math.sin(a)} y={280 - 250 * Math.cos(a)} textAnchor="middle" dominantBaseline="central" className="dm-hour">{String(i * 3).padStart(2, '0')}</text>; })}
        <text x="280" y="256" textAnchor="middle" dominantBaseline="central" className="dm-n">{grid[d][h]}</text>
        <text x="280" y="299" textAnchor="middle" dominantBaseline="central" className="dm-sub">{DOW[d]}</text>
        <text x="280" y="321" textAnchor="middle" dominantBaseline="central" className="dm-sub">{h2(h)}</text>
      </svg>
      <div>
        <h2>{DOW[best.dow]} at {h2(best.hour)} is your slot</h2>
        <p className="note">Hours run round the dial with midnight at the top. Monday is the inner ring, Sunday the outer one. Brighter means more sessions.</p>
        <div className="when-lists">
          <ul>{parts.map((p) => <li key={p.name}><span>{p.name}</span><i><u style={{ width: `${(p.n / most) * 100}%` }} /></i><b>{Math.round((p.n / acts.length) * 100)}%</b></li>)}</ul>
          <ul>{DOW.map((n, i) => <li key={n} className={hoverDow === i || (hover && d === i) ? 'hot' : ''} onPointerEnter={() => setHoverDow(i)} onPointerLeave={() => setHoverDow(null)}><span>{n}</span><i><u style={{ width: `${(byDay[i] / dayMost) * 100}%` }} /></i><b>{byDay[i]}</b></li>)}</ul>
        </div>
      </div>
    </section>
  );
}
