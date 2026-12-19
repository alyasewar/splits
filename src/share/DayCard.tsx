import { DayDial, INK } from '../day/Dials';
import { daySentence } from '../day/Day';
import { DOW, hm, MONTHS } from '../lib/wrap';
import type { DayRow } from '../lib/year';
import type { Usual } from '../lib/day';

/** One day as an image: the dial, then four measurements in blobs. */
export function DayCard({ day, usual }: { day: DayRow; usual: Usual }) {
  const d = new Date(day.t);
  const blobs: Array<{ shape: string; color: string; v: string; k: string }> = [];
  if (day.sleepH) blobs.push({ shape: 'M52 4C80 6 98 26 96 53 94 82 73 97 46 96 18 95 3 76 4 48 5 20 25 2 52 4Z', color: INK.sleep, v: hm(day.sleepH).replace('h ', ':').replace('m', ''), k: 'asleep' });
  if (day.steps) blobs.push({ shape: 'M50 3C64 3 66 14 78 19 91 25 98 35 96 50 94 64 89 69 84 80 78 93 64 97 50 96 36 97 22 93 16 80 11 69 5 64 4 50 2 35 9 25 22 19 34 14 36 3 50 3Z', color: INK.steps, v: day.steps >= 1000 ? `${(day.steps / 1000).toFixed(1)}k` : String(day.steps), k: 'steps' });
  if (day.rhr) blobs.push({ shape: 'M50 22C58 5 80 2 91 16 103 32 95 52 82 66 72 78 60 88 50 96 40 88 28 78 18 66 5 52 -3 32 9 16 20 2 42 5 50 22Z', color: INK.heart, v: String(Math.round(day.rhr)), k: 'bpm' });
  if (day.battery) blobs.push({ shape: 'M50 3C70 3 62 24 78 24 96 24 97 36 97 50 97 66 92 76 78 76 63 76 70 97 50 97 30 97 37 76 22 76 8 76 3 66 3 50 3 36 4 24 22 24 38 24 30 3 50 3Z', color: INK.battery, v: String(Math.round(day.battery)), k: 'battery' });
  return (
    <div className="card dark day-card">
      <p className="dc-date">{DOW[(d.getUTCDay() + 6) % 7]}<b>{d.getUTCDate()} {MONTHS[d.getUTCMonth()]}</b></p>
      <DayDial day={day} usual={usual} />
      <p className="dc-say">{daySentence(day, usual)}</p>
      <div className="dc-blobs">
        {blobs.map((b) => <svg key={b.k} viewBox="0 0 100 100"><path d={b.shape} fill={b.color} /><text x="50" y="53" textAnchor="middle" className="v">{b.v}</text><text x="50" y="68" textAnchor="middle" className="k">{b.k}</text></svg>)}
      </div>
      <div className="wm"><span className="wm-mark"><i />splits</span></div>
    </div>
  );
}
