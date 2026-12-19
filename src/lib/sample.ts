// A made-up year for a made-up athlete, so the cards can be tried before an
// export arrives. Deterministic: the same "random" year every time.

import type { Activity, Dataset, Day, Route, Sleep, Sport } from './types';
import { measure } from './gpx';
import { isoDay } from './ingest';

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export function sampleYear(year = 2026, until = Date.UTC(2026, 11, 18)): Dataset {
  const r = rng(7);
  const activities: Activity[] = [];
  const days: Day[] = [];
  const sleeps: Sleep[] = [];
  const first = Date.UTC(year, 0, 1);
  let fitness = 0;
  let trainedYesterday = false;

  for (let t = first; t <= until; t += 86400000) {
    const d = new Date(t);
    const dow = d.getUTCDay(); // 0 Sunday
    const month = d.getUTCMonth();
    const summer = month >= 5 && month <= 8; // hot months: fewer outdoor sessions
    fitness = Math.min(1, fitness + 0.004);

    // Sleep the night before.
    const bed = t - 86400000 + (22.6 + (dow === 5 || dow === 6 ? 1.1 : 0) + (r() - 0.5) * 1.4) * 3600000;
    const dur = (6.5 + r() * 1.7 + (dow === 6 ? 0.6 : 0) + (trainedYesterday ? 0.25 : 0)) * 3600;
    const wake = bed + dur * 1000;
    const awake = dur * (0.04 + r() * 0.05);
    const deep = dur * (0.14 + r() * 0.07);
    const rem = dur * (0.19 + r() * 0.06);
    sleeps.push({
      date: isoDay(wake), start: bed, end: wake, deepS: deep, remS: rem, awakeS: awake,
      lightS: dur - deep - rem - awake, score: Math.round(52 + (dur / 3600 - 6) * 13 + r() * 12),
    });

    const plan: Array<[Sport, number]> = [];
    if ([1, 3, 5].includes(dow) && r() < (summer ? 0.7 : 0.9)) plan.push(['run', 6.2 + r() * 2.5]);
    if (dow === 6 && r() < 0.8) plan.push(['run', 5.5 + r() * 1.5]);
    if ([2, 4].includes(dow) && r() < 0.75) plan.push(['strength', 18 + r() * 1.5]);
    if (dow === 0 && r() < 0.65) plan.push(['ride', 6.4 + r() * 2]);
    if (dow === 0 && r() < 0.25 && !plan.length) plan.push(['hike', 7 + r()]);
    if (r() < 0.08) plan.push(['yoga', 20 + r() * 2]);
    if (r() < 0.05) plan.push(['swim', 7 + r()]);
    if (r() < 0.09) plan.push(['walk', 18 + r() * 2]);

    let steps = 4300 + r() * 3200;
    for (const [sport, hour] of plan) {
      const start = t + hour * 3600000;
      let km = 0, min = 0, hr = 0;
      if (sport === 'run') {
        const long = dow === 6;
        km = long ? 12 + r() * 9 * (0.5 + fitness / 2) : 5 + r() * 4;
        const pace = (5.9 - fitness * 0.5 + (r() - 0.5) * 0.5 + (summer ? 0.25 : 0) + (dur < 6.5 * 3600 ? 0.22 : dur > 7.5 * 3600 ? -0.08 : 0)) * 60;
        min = (km * pace) / 60;
        hr = 146 + (r() - 0.5) * 14 + (long ? 4 : 0);
        steps += km * 1250;
      } else if (sport === 'ride') { km = 30 + r() * 45; min = (km / (25 + r() * 6)) * 60; hr = 132 + r() * 12; }
      else if (sport === 'hike') { km = 7 + r() * 8; min = km * 15; hr = 112 + r() * 10; steps += km * 1400; }
      else if (sport === 'walk') { km = 2.5 + r() * 3; min = km * 12; hr = 98 + r() * 8; steps += km * 1300; }
      else if (sport === 'swim') { km = 1.2 + r() * 1.3; min = km * 24; hr = 128 + r() * 10; }
      else if (sport === 'strength') { min = 35 + r() * 25; hr = 112 + r() * 14; }
      else { min = 30 + r() * 30; hr = 88 + r() * 10; }
      activities.push({
        start, sport, name: '', durationS: min * 60, distanceM: km * 1000,
        kcal: Math.round(min * (sport === 'yoga' ? 4 : sport === 'walk' ? 5 : 10) * (0.9 + r() * 0.2)),
        avgHr: Math.round(hr), maxHr: Math.round(hr + 14 + r() * 18),
        ascentM: sport === 'hike' ? 300 + r() * 700 : sport === 'ride' ? km * (5 + r() * 9) : sport === 'run' ? km * (2 + r() * 6) : 0,
      });
    }
    days.push({
      date: isoDay(t), steps: Math.round(steps),
      restingHr: Math.round(58 - fitness * 5 + (r() - 0.5) * 3 + (dur < 6.9 * 3600 ? 1.5 : 0) + (trainedYesterday ? 1.3 : 0)),
      stress: Math.round(24 + r() * 18 + (dow >= 1 && dow <= 4 ? 5 : 0) - (plan.length ? 3 : 0)),
      batteryHigh: Math.round(58 + (dur / 3600 - 6) * 14 + r() * 10),
    });
    trainedYesterday = plan.some(([sport]) => sport !== 'yoga' && sport !== 'walk');
  }
  return { activities, days, sleeps, routes: sampleRoutes(activities), files: ['sample year'], sample: true };
}

/** Made-up loops out at sea, each as long as the session it stands for. */
function sampleRoutes(activities: Activity[]): Route[] {
  const r = rng(21), far = activities.filter((a) => a.distanceM > 4000 && a.sport !== 'swim').sort((a, b) => b.durationS - a.durationS).slice(0, 30);
  return far.map((a) => {
    const n = 260, k = [2, 3, 5, 8, 13].map((f) => [f, r() * 7, (0.5 + r() * 0.5) / f ** 0.9]), squash = 0.5 + r() * 0.5, turn = r() * 6.3;
    const shape = Array.from({ length: n }, (_, i) => { const t = (i / (n - 1)) * 2 * Math.PI, q = 1 + 0.75 * k.reduce((s, [f, o, v]) => s + v * Math.sin(f * t + o), 0) * 0.8, x = q * Math.cos(t), y = q * Math.sin(t) * squash; return [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]; });
    let len = 0; shape.forEach((p, i) => { if (i) len += Math.hypot(p[0] - shape[i - 1][0], p[1] - shape[i - 1][1]); });
    const m = a.distanceM / len / 111195, climb = (a.ascentM ?? 0) / 2.4;
    const points = shape.map(([x, y], i): [number, number, number] => { const t = i / (n - 1); return [0.5 + y * m, -0.5 + x * m, 20 + climb * (Math.sin(Math.PI * t) ** 1.5 * 1.6 + 0.35 * Math.sin(t * 17 + turn) ** 2)]; });
    return { name: '', sport: a.sport, start: a.start, durationS: a.durationS, points, ...measure(points) };
  });
}
