// A day, in a sentence.
import type { Usual } from './day';
import { hm } from './wrap';
import type { DayRow } from './year';

export const nf = (n: number, d = 0) => n.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d });
export const dur = (s: number) => (s < 3600 ? `${Math.round(s / 60)} min` : hm(s / 3600));
const VERB: Record<string, string> = { run: 'ran', ride: 'rode', walk: 'walked', hike: 'hiked', swim: 'swam' };
const DOING: Record<string, string> = { strength: 'lifted', yoga: 'did yoga', other: 'trained' };

/** The day in a sentence: how you slept against your usual, then what you did. */
export function daySentence(d: DayRow, u: Usual) {
  const out: string[] = [];
  if (d.sleepH !== undefined) {
    const diff = u.sleepH !== undefined ? Math.round((d.sleepH - u.sleepH) * 60) : 0;
    out.push(`You slept ${hm(d.sleepH)}${u.sleepH === undefined ? '' : Math.abs(diff) < 10 ? ', about your usual' : `, ${Math.abs(diff)} minutes ${diff > 0 ? 'more' : 'less'} than usual`}`);
  }
  const did = d.acts.map((a) => (a.distanceM > 500 && VERB[a.sport] ? `${VERB[a.sport]} ${nf(a.distanceM / 1000, 1)} km` : `${VERB[a.sport] ?? DOING[a.sport] ?? 'trained'} for ${dur(a.durationS)}`));
  if (did.length) out.push(`${out.length ? 'then ' : 'You '}${did.length > 1 ? `${did.slice(0, -1).join(', ')} and ${did.at(-1)}` : did[0]}`);
  else if (d.steps) out.push(out.length ? 'and took the day off' : 'You took the day off');
  return out.length ? `${out.join(', ')}.` : 'Nothing was recorded on this day.';
}

