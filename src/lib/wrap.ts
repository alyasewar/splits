// Everything the cards say, worked out once from the dataset and a period.
// Patterns are reported as "on these days … on those days", with how many
// days each side, and only when both sides have enough days to mean anything.

import type { Activity, Dataset, Sleep, Sport } from './types';
import { isoDay } from './ingest';

export type Period = { from: number; to: number; label: string; key: string };

export const SPORT_LABEL: Record<Sport, string> = {
  run: 'Running', ride: 'Cycling', walk: 'Walking', hike: 'Hiking', swim: 'Swimming',
  strength: 'Strength', yoga: 'Yoga & mobility', other: 'Other',
};
export const SPORT_COLOR: Record<Sport, string> = {
  run: '#ff6b3d', ride: '#3d7bff', walk: '#ffc93d', hike: '#5bbf6a', swim: '#3dd6e0',
  strength: '#b46bff', yoga: '#ff8fc8', other: '#9aa0a8',
};

const DAY = 86400000;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : NaN);
const sd = (xs: number[]) => { const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))); };
const defined = <T,>(xs: (T | undefined)[]) => xs.filter((x): x is T => x !== undefined && !(typeof x === 'number' && Number.isNaN(x)));

export function periodsFor(data: Dataset): Period[] {
  const years = new Set<number>();
  for (const a of data.activities) years.add(new Date(a.start).getUTCFullYear());
  for (const d of data.days) years.add(+d.date.slice(0, 4));
  const last = Math.max(...data.activities.map((a) => a.start), ...data.days.map((d) => Date.parse(d.date)), 0);
  const out: Period[] = [...years].sort((a, b) => b - a).map((y) => ({
    from: Date.UTC(y, 0, 1), to: Date.UTC(y + 1, 0, 1) - 1, label: String(y), key: String(y),
  }));
  if (last) {
    const end = Date.UTC(new Date(last).getUTCFullYear(), new Date(last).getUTCMonth(), new Date(last).getUTCDate() + 1) - 1;
    out.push({ from: end + 1 - 365 * DAY, to: end, label: 'Last 12 months', key: 'last12' });
  }
  return out;
}

export type Pattern = { title: string; detail: string; n: string };
export type Advice = { title: string; detail: string; basis: string };

export type Wrap = ReturnType<typeof wrap>;

export function wrap(data: Dataset, p: Period) {
  const acts = data.activities.filter((a) => a.start >= p.from && a.start <= p.to);
  const days = data.days.filter((d) => { const t = Date.parse(d.date); return t >= p.from && t <= p.to; });
  const sleeps = data.sleeps.filter((s) => s.end >= p.from && s.end <= p.to);
  const spanDays = Math.max(1, Math.round((Math.min(p.to, lastSeen(data)) - p.from) / DAY) + 1);
  const weeks = spanDays / 7;

  // Totals.
  const hours = sum(acts.map((a) => a.durationS)) / 3600;
  const km = sum(acts.map((a) => a.distanceM)) / 1000;
  const kcal = sum(defined(acts.map((a) => a.kcal)));
  const ascent = sum(defined(acts.map((a) => a.ascentM)));
  const activeDates = [...new Set(acts.map((a) => isoDay(a.start)))].sort();

  // Sports, by time spent.
  const bySportMap = new Map<Sport, { sport: Sport; hours: number; km: number; count: number }>();
  for (const a of acts) {
    const s = bySportMap.get(a.sport) ?? { sport: a.sport, hours: 0, km: 0, count: 0 };
    s.hours += a.durationS / 3600; s.km += a.distanceM / 1000; s.count++;
    bySportMap.set(a.sport, s);
  }
  const sports = [...bySportMap.values()].sort((a, b) => b.hours - a.hours);

  // Weekly minutes, for small bar charts and the guideline check.
  const weekly: number[] = [];
  for (let i = 0; i < Math.ceil(weeks); i++) weekly.push(0);
  for (const a of acts) {
    const i = Math.floor((a.start - p.from) / (7 * DAY));
    if (i >= 0 && i < weekly.length) weekly[i] += a.durationS / 60;
  }
  const minutesPerWeek = sum(weekly) / Math.max(1, weeks);

  // Calendar: one cell per day, for the heatmap.
  const minutesByDay = new Map<string, number>();
  for (const a of acts) minutesByDay.set(isoDay(a.start), (minutesByDay.get(isoDay(a.start)) ?? 0) + a.durationS / 60);
  const calendar: Array<{ date: string; minutes: number; dow: number }> = [];
  for (let t = p.from; t <= Math.min(p.to, lastSeen(data)); t += DAY) {
    calendar.push({ date: isoDay(t), minutes: minutesByDay.get(isoDay(t)) ?? 0, dow: (new Date(t).getUTCDay() + 6) % 7 });
  }

  // Streaks of consecutive active days.
  let best = { length: 0, from: '', to: '' }, run = 0, runFrom = '';
  for (let i = 0; i < activeDates.length; i++) {
    const prev = i ? Date.parse(activeDates[i - 1]) : NaN;
    run = Date.parse(activeDates[i]) - prev === DAY ? run + 1 : 1;
    if (run === 1) runFrom = activeDates[i];
    if (run > best.length) best = { length: run, from: runFrom, to: activeDates[i] };
  }

  // Weekdays and hours.
  const dowCount = [0, 0, 0, 0, 0, 0, 0]; // Monday first
  const hourCount = new Array(24).fill(0) as number[];
  for (const a of acts) {
    const d = new Date(a.start);
    dowCount[(d.getUTCDay() + 6) % 7]++;
    hourCount[d.getUTCHours()]++;
  }
  const bestDow = dowCount.indexOf(Math.max(...dowCount));
  const quietDow = dowCount.indexOf(Math.min(...dowCount));
  const share = (h0: number, h1: number) => sum(hourCount.slice(h0, h1)) / Math.max(1, acts.length);
  const tod = [
    { key: 'dawn', label: 'Early bird', blurb: 'Most of your sessions start before 9 am.', share: share(4, 9) },
    { key: 'midday', label: 'Lunch-break mover', blurb: 'Your favourite window is the middle of the day.', share: share(11, 15) },
    { key: 'evening', label: 'Golden-hour regular', blurb: 'You do your best moving after work.', share: share(16, 21) },
    { key: 'night', label: 'Night owl', blurb: 'You train while most people wind down.', share: share(21, 24) + share(0, 4) },
  ].sort((a, b) => b.share - a.share)[0];

  // Highlights.
  const longest = [...acts].sort((a, b) => b.durationS - a.durationS)[0] as Activity | undefined;
  const farthest = [...acts].filter((a) => a.distanceM > 0).sort((a, b) => b.distanceM - a.distanceM)[0] as Activity | undefined;
  const runs = acts.filter((a) => a.sport === 'run' && a.distanceM >= 3000);
  const fastest = [...runs].sort((a, b) => a.durationS / a.distanceM - b.durationS / b.distanceM)[0];
  const months = new Array(12).fill(0) as number[];
  for (const a of acts) months[new Date(a.start).getUTCMonth()] += a.durationS / 3600;
  const bestMonth = months.indexOf(Math.max(...months));

  // Heart.
  const avgHrs = defined(acts.map((a) => a.avgHr));
  const workoutBeats = sum(acts.filter((a) => a.avgHr).map((a) => (a.avgHr as number) * (a.durationS / 60)));
  const maxHr = Math.max(0, ...defined(acts.map((a) => a.maxHr)));
  const rhr = days.filter((d) => d.restingHr);
  const rhrFirst = mean(rhr.slice(0, 30).map((d) => d.restingHr as number));
  const rhrLast = mean(rhr.slice(-30).map((d) => d.restingHr as number));

  // Sleep.
  const sleepHours = sleeps.map((s) => (s.end - s.start - (s.awakeS ?? 0) * 1000) / 3600000);
  const bedMinutes = sleeps.map((s) => { const d = new Date(s.start); let m = d.getUTCHours() * 60 + d.getUTCMinutes(); if (m < 12 * 60) m += 24 * 60; return m; });
  const wakeMinutes = sleeps.map((s) => { const d = new Date(s.end); return d.getUTCHours() * 60 + d.getUTCMinutes(); });
  const stage = (k: keyof Sleep) => mean(defined(sleeps.map((s) => s[k] as number | undefined))) / 3600;
  const bestNight = [...sleeps].sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || (b.end - b.start) - (a.end - a.start))[0];

  // Steps.
  const stepDays = days.filter((d) => d.steps);
  const steps = sum(stepDays.map((d) => d.steps as number));
  const stepSum = new Array(12).fill(0) as number[], stepN = new Array(12).fill(0) as number[];
  for (const d of stepDays) { const m = +d.date.slice(5, 7) - 1; stepSum[m] += d.steps as number; stepN[m]++; }
  const stepMonths = stepSum.map((x, i) => (stepN[i] ? x / stepN[i] : 0));
  const bestStepDay = [...stepDays].sort((a, b) => (b.steps ?? 0) - (a.steps ?? 0))[0];

  return {
    period: p, sample: !!data.sample, spanDays, weeks,
    count: acts.length, hours, km, kcal, ascent,
    activeDays: activeDates.length, sports, weekly, minutesPerWeek, calendar,
    streak: best, dowCount, bestDow, quietDow, hourCount, tod,
    longest, farthest, fastest, months, bestMonth,
    heart: { avg: mean(avgHrs), max: maxHr, beats: workoutBeats, rhrFirst, rhrLast, rhrDays: rhr.length },
    sleep: {
      nights: sleeps.length, avg: mean(sleepHours), bed: mean(bedMinutes), bedSd: sd(bedMinutes), wake: mean(wakeMinutes),
      deep: stage('deepS'), rem: stage('remS'), light: stage('lightS'), awake: stage('awakeS'),
      score: mean(defined(sleeps.map((s) => s.score))), best: bestNight,
      sevenPlus: sleepHours.filter((h) => h >= 7).length,
      recent: sleeps.slice(-14).map((s, i) => ({ h: sleepHours[sleepHours.length - Math.min(14, sleeps.length) + i], s })),
    },
    stepMonths,
    steps: { total: steps, days: stepDays.length, avg: steps / Math.max(1, stepDays.length), best: bestStepDay, tenK: stepDays.filter((d) => (d.steps ?? 0) >= 10000).length },
    patterns: patterns(data, acts, days),
    advice: [] as Advice[],
  };
}

function lastSeen(data: Dataset) {
  return Math.max(
    ...data.activities.map((a) => a.start),
    ...data.days.map((d) => Date.parse(d.date) + DAY - 1),
    ...data.sleeps.map((s) => s.end),
    0,
  );
}

/** Associations worth a look. Never causes: just what tends to go together. */
function patterns(data: Dataset, acts: Activity[], days: Dataset['days']): Pattern[] {
  const out: Pattern[] = [];
  const sleepByDate = new Map(data.sleeps.map((s) => [s.date, (s.end - s.start - (s.awakeS ?? 0) * 1000) / 3600000]));

  // Run pace after a long night versus a short one.
  const runs = acts.filter((a) => a.sport === 'run' && a.distanceM >= 3000);
  const paceAfter = (cond: (h: number) => boolean) => runs.filter((a) => { const h = sleepByDate.get(isoDay(a.start)); return h !== undefined && cond(h); })
    .map((a) => a.durationS / (a.distanceM / 1000));
  const longN = paceAfter((h) => h >= 7.5), shortN = paceAfter((h) => h < 6.5);
  if (longN.length >= 6 && shortN.length >= 6) {
    const diff = mean(shortN) - mean(longN);
    if (Math.abs(diff) >= 5) {
      out.push({
        title: diff > 0 ? `After 7½ hours of sleep or more, your runs were ${fmtSec(diff)} per km quicker` : `Short nights didn't slow your runs down`,
        detail: `Average pace ${pace(mean(longN))} after long nights, ${pace(mean(shortN))} after nights under 6½ hours.`,
        n: `${longN.length} and ${shortN.length} runs`,
      });
    }
  }

  // Resting heart rate the morning after a training day versus a rest day.
  const trained = new Set(acts.filter((a) => a.durationS >= 30 * 60).map((a) => isoDay(a.start)));
  const after = (cond: boolean) => days.filter((d) => d.restingHr && trained.has(isoDay(Date.parse(d.date) - DAY)) === cond).map((d) => d.restingHr as number);
  const rA = after(true), rB = after(false);
  if (rA.length >= 10 && rB.length >= 10) {
    const diff = mean(rA) - mean(rB);
    if (Math.abs(diff) >= 0.7) {
      out.push({
        title: diff > 0 ? `Your resting heart rate runs ${diff.toFixed(1)} bpm higher the morning after a workout` : `Your resting heart rate is lower the morning after a workout`,
        detail: `${mean(rA).toFixed(1)} bpm after training days, ${mean(rB).toFixed(1)} after rest days.`,
        n: `${rA.length} and ${rB.length} mornings`,
      });
    }
  }

  // Sleep on training days versus rest days.
  const sleptAfter = (cond: boolean) => [...sleepByDate.entries()].filter(([date]) => trained.has(isoDay(Date.parse(date) - DAY)) === cond).map(([, h]) => h);
  const sA = sleptAfter(true), sB = sleptAfter(false);
  if (sA.length >= 10 && sB.length >= 10) {
    const diff = (mean(sA) - mean(sB)) * 60;
    if (Math.abs(diff) >= 8) {
      out.push({
        title: diff > 0 ? `You sleep ${Math.round(diff)} minutes longer after a workout day` : `You sleep ${Math.round(-diff)} minutes less after a workout day`,
        detail: `${hm(mean(sA))} after training days, ${hm(mean(sB))} after rest days.`,
        n: `${sA.length} and ${sB.length} nights`,
      });
    }
  }

  // Stress on active versus inactive days.
  const stressOn = (cond: boolean) => days.filter((d) => d.stress !== undefined && trained.has(d.date) === cond).map((d) => d.stress as number);
  const tA = stressOn(true), tB = stressOn(false);
  if (tA.length >= 10 && tB.length >= 10) {
    const diff = mean(tA) - mean(tB);
    if (Math.abs(diff) >= 2) {
      out.push({
        title: diff < 0 ? `Days you trained read as calmer` : `Days you trained read as more stressful`,
        detail: `Average all-day stress ${Math.round(mean(tA))} on training days, ${Math.round(mean(tB))} on the rest (Garmin's 0–100 scale).`,
        n: `${tA.length} and ${tB.length} days`,
      });
    }
  }
  return out;
}

/** Gentle suggestions, each tied to a published guideline or to your own numbers. */
export function adviceFor(w: Wrap): Advice[] {
  const out: Advice[] = [];
  const mpw = w.minutesPerWeek;
  if (w.count) {
    if (mpw < 150) out.push({ title: `Aim for 150 minutes a week`, detail: `You averaged ${Math.round(mpw)}. Another ${Math.round(150 - mpw)} minutes a week, about two brisk walks, gets you there.`, basis: 'WHO 2020 physical activity guidelines: 150–300 min moderate a week' });
    else if (mpw <= 300) out.push({ title: `You're inside the healthy range`, detail: `${Math.round(mpw)} minutes a week sits within the 150–300 recommended for adults. Keep the rhythm.`, basis: 'WHO 2020 physical activity guidelines' });
    else out.push({ title: `Plenty of volume: protect recovery`, detail: `${Math.round(mpw)} minutes a week is well past the guideline. Easy days and a full rest day keep it sustainable.`, basis: 'WHO 2020 guidelines; general training practice' });
  }
  const strength = w.sports.find((s) => s.sport === 'strength');
  const strengthPerWeek = (strength?.count ?? 0) / Math.max(1, w.weeks);
  if (w.count && strengthPerWeek < 2) out.push({ title: `Add a second strength day`, detail: `You did ${strengthPerWeek < 0.1 ? 'almost no' : `about ${strengthPerWeek.toFixed(1)}`} strength session${strengthPerWeek >= 0.95 && strengthPerWeek < 1.05 ? '' : 's'} a week. Two a week is the recommendation, at any level.`, basis: 'WHO 2020: muscle-strengthening on 2 or more days a week' });
  if (w.sleep.nights >= 14) {
    if (w.sleep.avg < 7) out.push({ title: `Find twenty more minutes of sleep`, detail: `You averaged ${hm(w.sleep.avg)} asleep. Adults do best with 7 hours or more, and an earlier, steadier bedtime is the easiest lever.`, basis: 'AASM / Sleep Research Society consensus: 7+ hours for adults' });
    if (w.sleep.bedSd > 50) out.push({ title: `Keep your bedtime steadier`, detail: `Your bedtime swung by about ${Math.round(w.sleep.bedSd)} minutes either way. A regular schedule tends to mean better sleep.`, basis: 'Sleep regularity research; your own bedtimes' });
  }
  if (w.count >= 20) {
    const quiet = DOW[w.quietDow];
    out.push({ title: `${quiet}s are your open slot`, detail: `Only ${w.dowCount[w.quietDow]} sessions landed on a ${quiet} all ${w.period.key === 'last12' ? 'year' : w.period.label}. If you want more, that's where it fits.`, basis: 'Your own calendar' });
  }
  return out.slice(0, 4);
}

// ---------------------------------------------------------------------------
// Fun comparisons.

export const DOW = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function fmtSec(s: number) { return s >= 60 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : `${Math.round(s)} s`; }
export function pace(secPerKm: number) { return `${Math.floor(secPerKm / 60)}:${String(Math.round(secPerKm % 60)).padStart(2, '0')} /km`; }
export function hm(h: number) { const m = Math.round(h * 60); return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`; }
export function clockOf(min: number) { const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
export function dateLabel(ms: number | string) {
  const d = new Date(typeof ms === 'string' ? Date.parse(ms) : ms);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3)}`;
}

/** Distance in things people know. */
export function distanceFacts(km: number) {
  return [
    { n: km / 42.195, unit: 'marathons' },
    { n: (km * 1000) / 400, unit: 'laps of a running track' },
    { n: km / 40075 * 100, unit: '% of the way round the Earth' },
  ];
}

/** Calories, as a plate of food. Typical portions, rounded. */
export const FOODS = [
  { emoji: '🍕', name: 'slices of pizza', kcal: 285 },
  { emoji: '🍔', name: 'burgers', kcal: 540 },
  { emoji: '🍩', name: 'doughnuts', kcal: 260 },
  { emoji: '🍌', name: 'bananas', kcal: 105 },
  { emoji: '🧋', name: 'bubble teas', kcal: 350 },
];
