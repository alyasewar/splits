import { describe, expect, it } from 'vitest';
import { fromTexts, parseCsv, sportOf } from '../src/lib/ingest';
import { sampleYear } from '../src/lib/sample';
import { periodsFor, wrap } from '../src/lib/wrap';
import { biggestWeek, dayRows, median, metricValue, rolling, trend, weekGrid } from '../src/lib/year';
import type { Activity } from '../src/lib/types';

const run = (date: string, km: number, min: number): Activity => ({ start: Date.parse(`${date}T06:30:00Z`), sport: 'run', name: '', durationS: min * 60, distanceM: km * 1000 });

describe('reading exports', () => {
  it('reads quoted cells in a Garmin Connect CSV, in kilometres', () => {
    const csv = 'Activity Type,Date,Title,Distance,Time,Avg HR\nRunning,2026-03-01 06:30:00,"Easy, slow",10.00,01:00:00,150\nRunning,2026-03-03 06:30:00,"He said ""go""",5.00,00:25:00,160\n';
    expect(parseCsv(csv)[1].Title).toBe('He said "go"');
    const { activities } = fromTexts([{ name: 'Activities.csv', text: csv }]);
    expect(activities.map((a) => [a.distanceM, a.durationS])).toEqual([[10000, 3600], [5000, 1500]]);
    expect(new Date(activities[0].start).getUTCHours()).toBe(6);
  });

  it('turns summarizedActivities milliseconds and centimetres into seconds and metres', () => {
    const start = Date.UTC(2026, 2, 1, 6, 30);
    const text = JSON.stringify([{ summarizedActivitiesExport: [{ activityType: 'running', startTimeLocal: start, duration: 3600000, distance: 1000000, elevationGain: 12000, avgHr: 150 }] }]);
    const [a] = fromTexts([{ name: 'x_summarizedActivities.json', text }]).activities;
    expect([a.durationS, a.distanceM, a.ascentM]).toEqual([3600, 10000, 120]);
  });

  it('does not count the same session twice', () => {
    const csv = 'Activity Type,Date,Distance,Time\nRunning,2026-03-01 06:30:00,10.00,01:00:00\n';
    expect(fromTexts([{ name: 'a.csv', text: csv }, { name: 'b.csv', text: csv }]).activities).toHaveLength(1);
  });

  it('does not count a night of sleep as a workout', () => {
    const csv = 'Date,Activity Type,Duration,Distance\n2025-04-01T07:00:00Z,Running,00:42:00,6.2\n2025-04-02T07:00:00Z,Sleep,08:15:00,\n';
    expect(fromTexts([{ name: 'a.csv', text: csv }]).activities.map((a) => a.sport)).toEqual(['run']);
  });

  it('names sports', () => expect(['trail_running', 'indoor_cycling', 'lap_swimming', 'hiking'].map(sportOf)).toEqual(['run', 'ride', 'swim', 'hike']));
});

describe('the year', () => {
  const data = sampleYear();
  const period = periodsFor(data)[0];
  const rows = dayRows(data, period);

  it('has one row per day with no gaps, and agrees with the cards', () => {
    expect(rows[0].date).toBe('2026-01-01');
    expect(rows.at(-1)!.date).toBe('2026-12-18');
    expect(rows).toHaveLength(352);
    const w = wrap(data, period);
    expect(rows.reduce((s, r) => s + r.minutes, 0) / 60).toBeCloseTo(w.hours, 6);
    expect(rows.filter((r) => r.acts.length)).toHaveLength(w.activeDays);
  });

  it('is empty for a period without data', () => expect(dayRows(data, { from: 0, to: 1, key: 'x', label: 'x' })).toEqual([]));

  it('averages over gaps without inventing values', () => {
    expect(rolling([1, undefined, 3, undefined, 5], 4)[2]).toBe(3);
    expect(rolling([1, undefined, undefined, undefined], 2)).toEqual([undefined, undefined, undefined, undefined]);
  });

  it('compares the first and last third', () => {
    const t = trend(['01', '02', '03', '04', '05', '06'].map((d, i) => run(`2026-01-${d}`, 10, 60 - i)), 'pace');
    expect([t.n, t.early, t.late]).toEqual([2, 357, 333]);
    expect(metricValue(run('2026-01-01', 0.4, 5), 'pace')).toBeUndefined();
    expect(median([])).toBeNaN();
  });

  it('places sessions by weekday and hour', () => {
    expect(weekGrid([run('2026-03-02', 5, 30), run('2026-03-09', 5, 30)]).best).toEqual({ dow: 0, hour: 6, n: 2 });
  });

  it('counts weeks from Monday', () => {
    const d = { activities: [run('2026-03-01', 5, 30), run('2026-03-02', 5, 30), run('2026-03-08', 5, 40)], days: [], sleeps: [], files: [] };
    expect(biggestWeek(dayRows(d, periodsFor(d)[0]))).toEqual({ t: Date.UTC(2026, 2, 2), minutes: 70 });
  });
});
