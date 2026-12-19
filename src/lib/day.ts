// What one day looks like next to your usual. "Usual" is always your own
// median over the sixty days before, never a target someone else set.

import type { Dataset } from './types';
import { dayRows, median, type DayRow } from './year';

const DAY = 86400000;

export const allDays = (data: Dataset) => dayRows(data, { from: -Infinity, to: Infinity, key: 'all', label: 'all' });

export type Usual = { steps?: number; sleepH?: number; rhr?: number; stress?: number; battery?: number; minutes?: number };

export function usualBefore(rows: DayRow[], i: number): Usual {
  const past = rows.slice(Math.max(0, i - 60), i);
  const mid = (get: (r: DayRow) => number | undefined) => {
    const xs = past.map(get).filter((v): v is number => v !== undefined);
    return xs.length >= 7 ? median(xs) : undefined;
  };
  return {
    steps: mid((r) => r.steps), sleepH: mid((r) => r.sleepH), rhr: mid((r) => r.rhr),
    stress: mid((r) => r.stress), battery: mid((r) => r.battery),
    minutes: mid((r) => (r.minutes > 0 ? r.minutes : undefined)),
  };
}

/** The Monday-to-Sunday week around a day; days without a row are undefined. */
export function weekOf(rows: DayRow[], i: number): Array<DayRow | undefined> {
  const monday = rows[i].t - ((new Date(rows[i].t).getUTCDay() + 6) % 7) * DAY;
  return Array.from({ length: 7 }, (_, k) => rows[i - Math.round((rows[i].t - monday) / DAY) + k]);
}

/** Consecutive active days ending on this day, or on the day before if this one is a rest day. */
export function streakAt(rows: DayRow[], i: number) {
  let k = rows[i].acts.length ? i : i - 1, n = 0;
  while (k >= 0 && rows[k].acts.length) { n++; k--; }
  return n;
}

/** Lowest and highest value over the year before a day, for drawing a scale. */
export function rangeOf(rows: DayRow[], i: number, get: (r: DayRow) => number | undefined) {
  let lo = Infinity, hi = -Infinity;
  for (const r of rows.slice(Math.max(0, i - 364), i + 1)) { const v = get(r); if (v !== undefined) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
  return Number.isFinite(lo) ? { lo, hi } : undefined;
}

/** Degrees round a 24-hour dial, with midnight at the top. */
export const clockAngle = (ms: number) => ((((ms % DAY) + DAY) % DAY) / DAY) * 360;
