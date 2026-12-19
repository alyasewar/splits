// The numbers behind the Year view: one row per day, plus the comparisons the
// page makes. Everything here is a plain function of the dataset and a period.

import type { Activity, Dataset, Sleep, Sport } from './types';
import { isoDay } from './ingest';
import type { Period } from './wrap';

const DAY = 86400000;

export type Group = 'ride' | 'run' | 'foot' | 'strength' | 'other';
export const GROUPS: Group[] = ['ride', 'run', 'foot', 'strength', 'other'];
export const GROUP_LABEL: Record<Group, string> = { ride: 'Cycling', run: 'Running', foot: 'Walking & hiking', strength: 'Strength', other: 'Everything else' };
export const GROUP_COLOR: Record<Group, string> = { ride: '#257de0', run: '#f47230', foot: '#00b894', strength: '#6a4ce2', other: '#9a958a' };

export function groupOf(s: Sport): Group {
  if (s === 'walk' || s === 'hike') return 'foot';
  return s === 'ride' || s === 'run' || s === 'strength' ? s : 'other';
}

export type DayRow = {
  t: number;
  date: string;
  acts: Activity[];
  minutes: number;
  sleepH?: number;
  rhr?: number;
  steps?: number;
  stress?: number;
  battery?: number;
  sleep?: Sleep;
};

export const median = (xs: number[]) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Every day of the period that could have data: from the first record to the last. */
export function dayRows(data: Dataset, p: Period): DayRow[] {
  const stamps = [
    ...data.activities.map((a) => a.start),
    ...data.days.map((d) => Date.parse(d.date)),
    ...data.sleeps.map((s) => Date.parse(s.date)),
  ].filter((t) => t >= p.from && t <= p.to);
  if (!stamps.length) return [];
  let lo = Infinity, hi = -Infinity;
  for (const t of stamps) { if (t < lo) lo = t; if (t > hi) hi = t; }
  const rows: DayRow[] = [];
  const index = new Map<string, DayRow>();
  for (let t = Math.floor(lo / DAY) * DAY; t <= hi; t += DAY) {
    const row: DayRow = { t, date: isoDay(t), acts: [], minutes: 0 };
    rows.push(row);
    index.set(row.date, row);
  }
  for (const a of data.activities) {
    const r = index.get(isoDay(a.start));
    if (r) { r.acts.push(a); r.minutes += a.durationS / 60; }
  }
  for (const d of data.days) {
    const r = index.get(d.date);
    if (r) { r.rhr = d.restingHr; r.steps = d.steps; r.stress = d.stress; r.battery = d.batteryHigh; }
  }
  for (const s of data.sleeps) {
    const r = index.get(s.date);
    if (r) { r.sleep = s; r.sleepH = (s.end - s.start - (s.awakeS ?? 0) * 1000) / 3600000; }
  }
  return rows;
}

/** Centred moving average that skips gaps; undefined where under three days have data. */
export function rolling(values: Array<number | undefined>, width = 14): Array<number | undefined> {
  const half = Math.floor(width / 2);
  return values.map((_, i) => {
    const w = values.slice(Math.max(0, i - half), i + half + 1).filter((v): v is number => v !== undefined);
    return w.length >= 3 ? w.reduce((a, b) => a + b, 0) / w.length : undefined;
  });
}

export type Metric = 'pace' | 'distance' | 'duration' | 'hr';

export function metricValue(a: Activity, m: Metric): number | undefined {
  if (m === 'pace') return a.distanceM >= 1000 ? a.durationS / (a.distanceM / 1000) : undefined;
  if (m === 'distance') return a.distanceM > 0 ? a.distanceM / 1000 : undefined;
  if (m === 'hr') return a.avgHr;
  return a.durationS / 60;
}

export type Trend = { points: Array<{ a: Activity; v: number }>; early: number; late: number; n: number };

/** Each session's value, and the typical (median) value of the first and last third. */
export function trend(acts: Activity[], m: Metric): Trend {
  const points = acts.flatMap((a) => { const v = metricValue(a, m); return v === undefined ? [] : [{ a, v }]; });
  const n = Math.floor(points.length / 3);
  return { points, n, early: median(points.slice(0, n).map((p) => p.v)), late: median(points.slice(points.length - n).map((p) => p.v)) };
}

/** Sessions started in each hour of each weekday, Monday first. */
export function weekGrid(acts: Activity[]) {
  const grid = Array.from({ length: 7 }, () => new Array(24).fill(0) as number[]);
  for (const a of acts) { const d = new Date(a.start); grid[(d.getUTCDay() + 6) % 7][d.getUTCHours()]++; }
  let best = { dow: 0, hour: 0, n: 0 };
  grid.forEach((r, dow) => r.forEach((n, hour) => { if (n > best.n) best = { dow, hour, n }; }));
  return { grid, best };
}

export type Best = { label: string; value: string; date: string; note?: string };

export function biggestWeek(rows: DayRow[]) {
  // Weeks start on Monday, like the watch's.
  const weeks = new Map<number, number>();
  for (const r of rows) {
    const monday = r.t - ((new Date(r.t).getUTCDay() + 6) % 7) * DAY;
    weeks.set(monday, (weeks.get(monday) ?? 0) + r.minutes);
  }
  const [t, minutes] = [...weeks].sort((a, b) => b[1] - a[1])[0] ?? [0, 0];
  return { t, minutes };
}
