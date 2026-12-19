// What the numbers suggest doing. Two parts: a reading for one day, and a few
// findings for a whole period. Each finding compares your own days with your own
// days, says how many there were, and ends with one thing to try.

import type { DayRow } from './year';
import { median } from './year';
import { usualBefore } from './day';
import { clockOf, DOW, hm } from './wrap';

const DAY = 86400000;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const known = (xs: Array<number | undefined>) => xs.filter((x): x is number => x !== undefined && !Number.isNaN(x));

export type Signal = { text: string; good: boolean };
export type Reading = { level: 'push' | 'steady' | 'easy'; title: string; advice: string; signals: Signal[] };

/** How ready you look for the day, from four signals against your own usual. Undefined when there is too little to go on. */
export function readingFor(rows: DayRow[], i: number): Reading | undefined {
  const d = rows[i], u = usualBefore(rows, i);
  const signals: Signal[] = [];
  if (d.sleepH !== undefined && u.sleepH !== undefined) {
    const m = Math.round((d.sleepH - u.sleepH) * 60);
    signals.push({ good: m > -45, text: m <= -45 ? `You slept ${Math.abs(m)} minutes less than usual` : m >= 30 ? `You slept ${m} minutes more than usual` : 'You slept about as long as usual' });
  }
  if (d.rhr !== undefined && u.rhr !== undefined) {
    const b = Math.round(d.rhr - u.rhr);
    signals.push({ good: b < 3, text: b >= 3 ? `Your resting heart rate is ${b} bpm above usual` : b <= -2 ? `Your resting heart rate is ${-b} bpm below usual` : 'Your resting heart rate is normal for you' });
  }
  if (d.battery !== undefined && u.battery !== undefined) {
    const b = Math.round(d.battery - u.battery);
    signals.push({ good: b > -12, text: b <= -12 ? `Your Body Battery peaked ${-b} points lower than usual` : b >= 8 ? `Your Body Battery peaked ${b} points higher than usual` : 'Your Body Battery charged as usual' });
  }
  const load = loadBefore(rows, i);
  if (load) {
    const p = Math.round((load.ratio - 1) * 100);
    signals.push({ good: load.ratio < 1.4, text: p >= 40 ? `You trained ${p}% more this past week than in the weeks before` : p <= -35 ? `It's been a light week, ${-p}% under the weeks before` : 'Your past week matches the weeks before' });
  }
  if (signals.length < 2) return undefined;
  const bad = signals.filter((s) => !s.good).length;
  const level = bad >= 2 ? 'easy' : bad === 1 ? 'steady' : 'push';
  return {
    level, signals: signals.sort((a, b) => Number(a.good) - Number(b.good)),
    title: { push: 'A good day to push', steady: 'Train, but keep it comfortable', easy: 'A day to go easy' }[level],
    advice: {
      push: 'Nothing is out of line. If you had a hard session planned, this is a fair day for it.',
      steady: 'One thing is off. Do what you planned at a pace where you could still talk.',
      easy: 'More than one thing is off. A walk, some mobility and an early night will do more than a hard session.',
    }[level],
  };
}

/** Training in the seven days before this one, beside the weekly average of the four weeks before those. */
export function loadBefore(rows: DayRow[], i: number) {
  if (i < 35) return undefined;
  const total = (xs: DayRow[]) => xs.reduce((s, r) => s + r.minutes, 0);
  const week = total(rows.slice(i - 7, i)), month = total(rows.slice(i - 35, i - 7)) / 4;
  return month >= 45 ? { week, month, ratio: week / month } : undefined;
}

export type Finding = { id: string; title: string; a: { label: string; v: number; show: string }; b: { label: string; v: number; show: string }; from: string; tryThis: string };

/** Up to six findings, the largest differences first. */
export function findings(rows: DayRow[]): Finding[] {
  const out: Array<Finding & { weight: number }> = [];

  // Nights you went to bed earlier than your middle bedtime, beside later ones.
  const nights = rows.filter((r) => r.sleep && r.sleepH !== undefined).map((r) => ({ h: r.sleepH!, bed: ((r.sleep!.start % DAY) / 60000 + 720) % 1440 }));
  if (nights.length >= 30) {
    const mid = median(nights.map((n) => n.bed));
    const early = nights.filter((n) => n.bed <= mid - 15), late = nights.filter((n) => n.bed >= mid + 15);
    if (early.length >= 10 && late.length >= 10) {
      const gain = (mean(early.map((n) => n.h)) - mean(late.map((n) => n.h))) * 60;
      const by = clockOf(Math.round((mid - 15) / 15) * 15 + 720);
      if (gain >= 12) out.push({
        id: 'bedtime', weight: gain / 12, title: `In bed by ${by}, you sleep ${Math.round(gain)} minutes longer`,
        a: { label: `By ${by}`, v: mean(early.map((n) => n.h)), show: hm(mean(early.map((n) => n.h))) }, b: { label: 'Later', v: mean(late.map((n) => n.h)), show: hm(mean(late.map((n) => n.h))) },
        from: `${early.length} earlier and ${late.length} later nights`, tryThis: `Set a wind-down alarm for ${clockOf(Math.round((mid - 15) / 15) * 15 + 720 - 45)}.`,
      });
    }
  }

  // What a full night does to Body Battery.
  const charged = rows.filter((r) => r.sleepH !== undefined && r.battery !== undefined);
  const full = charged.filter((r) => r.sleepH! >= 7.5).map((r) => r.battery!), short = charged.filter((r) => r.sleepH! < 6.5).map((r) => r.battery!);
  if (full.length >= 10 && short.length >= 10) {
    const gain = mean(full) - mean(short);
    if (gain >= 4) out.push({
      id: 'charge', weight: gain / 4, title: `A full night starts your day ${Math.round(gain)} points higher`,
      a: { label: '7½ hours or more', v: mean(full), show: `${Math.round(mean(full))}` }, b: { label: 'Under 6½ hours', v: mean(short), show: `${Math.round(mean(short))}` },
      from: `Body Battery on ${full.length} and ${short.length} days`, tryThis: 'Plan hard sessions for the day after a long night, not a short one.',
    });
  }

  // Weeks that reach the 150-minute guideline, and how far the others fall short.
  const weeks: number[] = [];
  const first = rows.findIndex((r) => new Date(r.t).getUTCDay() === 1);
  for (let i = first; i >= 0 && i + 7 <= rows.length; i += 7) weeks.push(rows.slice(i, i + 7).reduce((s, r) => s + r.minutes, 0));
  if (weeks.length >= 8) {
    const hit = weeks.filter((m) => m >= 150), miss = weeks.filter((m) => m < 150);
    if (miss.length >= 2 && hit.length >= 2) {
      const gap = 150 - mean(miss);
      out.push({
        id: 'guideline', weight: 2 + miss.length / weeks.length, title: `${Math.round(gap)} more minutes would rescue your quiet weeks`,
        a: { label: `${hit.length} weeks past 150`, v: mean(hit), show: `${Math.round(mean(hit))} min` }, b: { label: `${miss.length} weeks short of it`, v: mean(miss), show: `${Math.round(mean(miss))} min` },
        from: `${weeks.length} full weeks. The guideline is the World Health Organization's`, tryThis: gap > 45 ? 'Book one longer session into any week that starts empty.' : 'In a quiet week, one brisk walk closes it.',
      });
    }
  }

  // Which weekdays carry the training, and which one is nearly always free.
  const by = DOW.map((_, k) => rows.filter((r) => (new Date(r.t).getUTCDay() + 6) % 7 === k));
  if (rows.length >= 56 && by.every((d) => d.length >= 6)) {
    const share = by.map((d) => d.filter((r) => r.minutes >= 10).length / d.length);
    const hi = share.indexOf(Math.max(...share)), lo = share.indexOf(Math.min(...share));
    if (share[hi] - share[lo] >= 0.2) out.push({
      id: 'weekday', weight: (share[hi] - share[lo]) * 6, title: `${DOW[lo]}s are where your routine slips`,
      a: { label: DOW[hi], v: share[hi], show: `${Math.round(share[hi] * 100)}%` }, b: { label: DOW[lo], v: share[lo], show: `${Math.round(share[lo] * 100)}%` },
      from: `Share of days with a session, ${rows.length} days`, tryThis: `Make ${DOW[lo]} your official rest day, or give it the shortest session of the week.`,
    });
  }

  // Resting heart rate after short nights.
  const beats = rows.filter((r) => r.sleepH !== undefined && r.rhr !== undefined);
  const rest = beats.filter((r) => r.sleepH! >= 7.5).map((r) => r.rhr!), tired = beats.filter((r) => r.sleepH! < 6.5).map((r) => r.rhr!);
  if (rest.length >= 10 && tired.length >= 10) {
    const up = mean(tired) - mean(rest);
    if (up >= 0.7) out.push({
      id: 'heart', weight: up * 1.5, title: `Short nights cost you ${up.toFixed(1)} heartbeats a minute`,
      a: { label: '7½ hours or more', v: mean(rest), show: `${mean(rest).toFixed(1)} bpm` }, b: { label: 'Under 6½ hours', v: mean(tired), show: `${mean(tired).toFixed(1)} bpm` },
      from: `Resting heart rate on ${rest.length} and ${tired.length} mornings`, tryThis: 'If it stays high for three mornings in a row, take an easier day.',
    });
  }

  // How hard the sessions are: easy work should be most of it.
  const acts = rows.flatMap((r) => r.acts).filter((a) => a.avgHr), top = Math.max(0, ...known(rows.flatMap((r) => r.acts.map((a) => a.maxHr))));
  if (acts.length >= 20 && top > 150) {
    const hard = acts.filter((a) => a.avgHr! >= top * 0.8).reduce((s, a) => s + a.durationS, 0), all = acts.reduce((s, a) => s + a.durationS, 0), p = hard / all;
    if (p >= 0.3) out.push({
      id: 'hard', weight: p * 7, title: `${Math.round(p * 100)}% of your training is hard`,
      a: { label: 'Easier', v: 1 - p, show: `${Math.round((1 - p) * 100)}%` }, b: { label: `Average above ${Math.round(top * 0.8)} bpm`, v: p, show: `${Math.round(p * 100)}%` },
      from: `${acts.length} sessions with heart rate`, tryThis: 'Endurance plans usually keep about a fifth hard. Slow one session a week until you can talk through it.',
    });
  }
  // Strength, which is easy to let slide.
  const lifts = rows.flatMap((r) => r.acts).filter((a) => a.sport === 'strength').length / (rows.length / 7);
  if (rows.length >= 56 && lifts > 0 && lifts < 1.8) out.push({
    id: 'strength', weight: 2 - lifts, title: `Strength is at ${lifts.toFixed(1)} sessions a week`,
    a: { label: 'Recommended', v: 2, show: '2' }, b: { label: 'You', v: lifts, show: lifts.toFixed(1) },
    from: `${Math.round(rows.length / 7)} weeks. The World Health Organization suggests two`, tryThis: 'Add a short one at home, on a day that already has a walk in it.',
  });

  return out.sort((a, b) => b.weight - a.weight).slice(0, 6).map(({ weight: _, ...f }) => f);
}
