import { describe, expect, it } from 'vitest';
import { fromTexts, parseCsv, sportOf } from '../src/lib/ingest';
import { sampleYear } from '../src/lib/sample';
import { periodsFor, wrap } from '../src/lib/wrap';
import { biggestWeek, dayRows, median, metricValue, rolling, trend, weekGrid } from '../src/lib/year';
import type { Activity } from '../src/lib/types';
import { findings, loadBefore, readingFor } from '../src/lib/insight';
import type { DayRow } from '../src/lib/year';
import { POSTERS } from '../src/share/posters';
import { joinRoutes, parseRoute, trimEnds } from '../src/lib/gpx';
import { apart, reach } from '../src/share/art';
import { allDays, clockAngle, streakAt, usualBefore, weekOf } from '../src/lib/day';
import { arc } from '../src/day/Dials';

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

describe('a day next to your usual', () => {
  const rows = allDays(sampleYear());
  it('has no usual until there is a week to compare with', () => {
    expect(usualBefore(rows, 0)).toEqual({ steps: undefined, sleepH: undefined, rhr: undefined, stress: undefined, battery: undefined, minutes: undefined });
    expect(usualBefore(rows, 200).steps).toBeGreaterThan(0);
  });
  it('only looks back, so a later day never changes an earlier one', () => {
    expect(usualBefore(rows.slice(0, 101), 100)).toEqual(usualBefore(rows, 100));
  });
  it('puts every day in a Monday-first week', () => {
    for (const i of [0, 50, rows.length - 1]) {
      const week = weekOf(rows, i);
      expect(week).toHaveLength(7);
      expect(week[(new Date(rows[i].t).getUTCDay() + 6) % 7]).toBe(rows[i]);
    }
  });
  it('counts a streak back from a rest day without breaking it', () => {
    const i = rows.findIndex((r, k) => k > 1 && !r.acts.length && rows[k - 1].acts.length);
    expect(streakAt(rows, i)).toBe(streakAt(rows, i - 1));
    expect(streakAt(rows, i - 1)).toBeGreaterThan(0);
  });
  it('places times on a 24-hour face with midnight at the top', () => {
    expect(clockAngle(Date.UTC(2026, 0, 1, 0))).toBe(0);
    expect(clockAngle(Date.UTC(2026, 0, 1, 18))).toBe(270);
  });
  it('draws a full ring as something you can see', () => {
    const [, x0, y0, x1, y1] = /^M([\d.]+),([\d.]+)A.* ([\d.]+),([\d.]+) M/.exec(arc(24, 13, 0, 360))!.map(Number);
    expect(Math.hypot(x1 - x0, y1 - y0)).toBeGreaterThan(20);
  });
});

describe('insights', () => {
  const t0 = Date.UTC(2026, 0, 5); // a Monday
  const rows = (n: number, f: (i: number) => Partial<DayRow>): DayRow[] => Array.from({ length: n }, (_, i) => ({ t: t0 + i * 86400000, date: new Date(t0 + i * 86400000).toISOString().slice(0, 10), acts: [], minutes: 0, ...f(i) }));

  it('says nothing when there is nothing to compare', () => {
    expect(findings([])).toEqual([]);
    expect(readingFor(rows(3, () => ({ sleepH: 7, rhr: 50 })), 2)).toBeUndefined();
    expect(findings(rows(120, () => ({ sleepH: 7.6, rhr: 50, battery: 80 })))).toEqual([]);
  });

  it('turns off-days into easier advice, and names what is off', () => {
    const data = rows(40, (i) => (i === 39 ? { sleepH: 5, rhr: 58, battery: 50, minutes: 40 } : { sleepH: 7.5, rhr: 50, battery: 80, minutes: 40 }));
    expect(readingFor(data, 38)?.level).toBe('push');
    const bad = readingFor(data, 39)!;
    expect(bad.level).toBe('easy');
    expect(bad.signals.filter((s) => !s.good)).toHaveLength(3);
  });

  it('compares the last week with the four before it, not counting today', () => {
    const data = rows(36, (i) => ({ minutes: i === 35 ? 999 : i >= 28 ? 60 : 30 }));
    expect(loadBefore(data, 35)).toEqual({ week: 420, month: 210, ratio: 2 });
    expect(loadBefore(data, 34)).toBeUndefined();
  });

  it('reports the body battery gap between full and short nights', () => {
    const f = findings(rows(60, (i) => (i % 2 ? { sleepH: 8, battery: 90 } : { sleepH: 6, battery: 70 }))).find((x) => x.id === 'charge')!;
    expect(f.title).toContain('20 points higher');
    expect([f.a.show, f.b.show]).toEqual(['90', '70']);
  });

  it('offers no more than six, each with something to try', () => {
    const d = sampleYear(), f = findings(dayRows(d, periodsFor(d)[0]));
    expect(f.length).toBeGreaterThan(2);
    expect(f.length).toBeLessThanOrEqual(6);
    for (const x of f) { expect(x.tryThis).not.toBe(''); expect(`${x.title}${x.from}${x.a.show}${x.b.show}`).not.toMatch(/NaN|undefined|Infinity/); }
  });
});

describe('posters', () => {
  it('have words for every picture that applies to the sample year', () => {
    const d = sampleYear(), p = periodsFor(d)[0], all = allDays(d), inside = dayRows(d, p);
    const src = { w: wrap(d, p), rows: inside, all, index: all.length - 1, found: findings(inside), routes: d.routes };
    const on = POSTERS.filter((x) => x.when(src));
    expect(on.length).toBeGreaterThan(12);
    for (const x of on) for (let u = 0; u < (x.units?.length ?? 1); u++) { const t = x.make(src, u); expect([t.label, t.big, t.say, t.story, ...t.stats.flat()].join('|')).not.toMatch(/NaN|undefined|Infinity|\|\|/); }
  });
});

describe('routes', () => {
  const gpx = (pts: string) => `<?xml version="1.0"?><gpx><metadata><time>2026-03-01T05:00:00Z</time></metadata><trk><name>Creek &amp; back</name><type>running</type><trkseg>${pts}</trkseg></trk></gpx>`;
  const line = Array.from({ length: 11 }, (_, i) => `<trkpt lat="${25 + i * 0.001}" lon="55.3"><ele>${i < 6 ? i * 10 : 100 - i * 10}</ele><time>2026-03-01T06:${String(i).padStart(2, '0')}:00Z</time></trkpt>`).join('');

  it('reads distance, climbing and time from a GPX file', () => {
    const r = parseRoute(gpx(line), 'a.gpx')!;
    expect([r.sport, r.name]).toEqual(['run', 'Creek & back']);
    expect(r.distanceM).toBeCloseTo(1112, 0);
    expect([r.ascentM, r.highM, r.durationS]).toEqual([50, 50, 600]);
  });
  it('reads a TCX file, and points with their attributes the other way round', () => {
    const tcx = `<TrainingCenterDatabase><Activities><Activity Sport="Biking"><Lap><Track>${[0, 1].map((i) => `<Trackpoint><Time>2026-03-01T06:0${i}:00Z</Time><Position><LatitudeDegrees>${25 + i * 0.01}</LatitudeDegrees><LongitudeDegrees>55</LongitudeDegrees></Position></Trackpoint>`).join('')}</Track></Lap></Activity></Activities></TrainingCenterDatabase>`;
    expect(parseRoute(tcx)).toMatchObject({ sport: 'ride', durationS: 60 });
    expect(parseRoute('<gpx><trk><trkseg><trkpt lon="1" lat="2"/><trkpt lon="1" lat="3"/></trkseg></trk></gpx>')!.points.map((p) => p[0])).toEqual([2, 3]);
    expect(parseRoute('<gpx></gpx>')).toBeNull();
  });
  it('cuts both ends off, so neither the first nor the last point is shown', () => {
    const { points } = parseRoute(gpx(line))!, cut = trimEnds(points, 200);
    expect(cut[0][0]).toBeGreaterThan(points[0][0] + 0.0015);
    expect(cut.at(-1)![0]).toBeLessThan(points.at(-1)![0] - 0.0015);
  });
  it('adds a route that has no session yet, and leaves one that does alone', () => {
    const r = parseRoute(gpx(line))!;
    expect(joinRoutes([], [r])).toHaveLength(1);
    expect(joinRoutes([{ ...run('2026-03-01', 1.1, 10), start: r.start! + 4 * 3600000 }], [r])).toHaveLength(1);
  });
  it('measures the way between two cities', () => {
    expect(apart('Dubai', 'London')).toBeGreaterThan(5400); expect(apart('Dubai', 'London')).toBeLessThan(5550);
    expect(reach('Dubai', 60).part).toBeLessThan(1);
    for (const km of [300, 3403, 12000]) { const { d, part } = reach('Dubai', km); expect(part).toBe(1); expect(d).toBeLessThanOrEqual(km); }
  });
});
