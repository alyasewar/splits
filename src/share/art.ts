// The drawings. Every mark stands for something in the data: a day, a week, a
// night, a session. `ring` drawings leave a hole in the middle for a number.

import { LAND } from './land';
import { flat } from '../lib/gpx';
import { clockOf, DOW, MONTHS, SPORT_LABEL, type Wrap } from '../lib/wrap';
import type { DayRow } from '../lib/year';
import type { Finding } from '../lib/insight';
import type { Activity, Route } from '../lib/types';
import { clockAngle, type usualBefore } from '../lib/day';
import { polar, type Box, type Pen } from './pen';

export type Art = (p: Pen, b: Box) => void;
/** Draws between `hole` and `r` from a centre. */
export type Ring = (p: Pen, x: number, y: number, r: number, hole: number) => void;

const TAU = Math.PI * 2;
export const nf = (n: number, d = 0) => n.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d });
/** A ring drawing used on its own, filling a box. */
export const alone = (ring: Ring, hole = 0.16): Art => (p, b) => { const r = Math.min(b.w, b.h) / 2; if (p.dark) p.disc(b.x + b.w / 2, b.y + b.h / 2, r * 1.15, p.glowRamp(b.x + b.w / 2, b.y + b.h / 2, r * 0.5, r * 1.15, p.s.colors[0] + '99', p.s.colors[0] + '00')); ring(p, b.x + b.w / 2, b.y + b.h / 2, r, r * hole); };
const chunk = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const avg = (xs: Array<number | undefined>) => { const k = xs.filter((x): x is number => x !== undefined); return k.length ? k.reduce((a, b) => a + b, 0) / k.length : undefined; };
const wob = (a: number, s: number) => 0.5 * Math.sin(a * 2 + s) + 0.3 * Math.sin(a * 3 - s * 1.7) + 0.2 * Math.sin(a * 7 + s * 0.6);

function monthMarks(p: Pen, x: number, y: number, r: number, rows: DayRow[], most: number) {
  const size = Math.min(most, r * 0.085);
  rows.forEach((d, i) => { const t = new Date(d.t); if (t.getUTCDate() !== 15) return; const [a, b] = polar(x, y, r, i / rows.length); p.font(size, 700); p.text(MONTHS[t.getUTCMonth()][0], a, b + size * 0.36, 'center'); });
}

/** The whole year on one dial: time moving, sleep, steps and resting heart rate. */
export const around = (rows: DayRow[], w: Wrap): Ring => (p, x, y, r, hole) => {
  const n = rows.length, span = r - hole, at = (k: number) => hole + span * k, most = Math.max(1, ...rows.map((d) => d.minutes)), day = (TAU * at(0.8)) / n;
  monthMarks(p, x, y, r - 14, rows, 26);
  rows.forEach((d, i) => {
    const t = (i + 0.5) / n, on = w.streak.from && d.date >= w.streak.from && d.date <= w.streak.to, [a, b] = polar(x, y, at(0.5), t), len = d.minutes ? 0.05 + 0.36 * Math.sqrt(d.minutes / most) : 0.012, [e, f] = polar(x, y, at(0.5 + len), t);
    p.line(a, b, e, f, Math.max(1.6, day * 0.6), on ? p.s.accent : p.s.ink, d.minutes ? 1 : 0.4);
  });
  const weeks = chunk(rows, 7), m = weeks.length;
  weeks.forEach((k, i) => {
    const s = avg(k.map((d) => d.sleepH)), st = avg(k.map((d) => d.steps));
    if (s) p.arc(x, y, at(0.38), (i + 0.1) / m, (i + 0.9) / m, span * (0.02 + 0.1 * Math.min(1, Math.max(0, (s - 5.5) / 3))), p.s.accent, 0.95, 'butt');
    if (st) { const [a, b] = polar(x, y, at(0.24), (i + 0.5) / m); p.disc(a, b, span * (0.008 + 0.026 * Math.min(1, st / 16000)), p.s.ink, 0.95); }
  });
  const hr = weeks.map((k) => avg(k.map((d) => d.rhr))), ok = hr.filter((v): v is number => v !== undefined);
  if (ok.length > 4) { const lo = Math.min(...ok), hi = Math.max(...ok); const pts = hr.flatMap((v, i) => (v === undefined ? [] : [polar(x, y, at(0.06 + 0.09 * ((v - lo) / Math.max(1, hi - lo))), (i + 0.5) / m)])); p.path(pts, 4, p.s.ink, 0.9); }
};

/** A trunk cut across: one ring a week, from January in the middle, as thick as the hours in it. */
export const trunk = (weekly: number[]): Ring => (p, x, y, r, hole) => {
  const total = weekly.reduce((s, v) => s + v + 22, 0), best = weekly.indexOf(Math.max(...weekly)), n = 180, start = Math.max(hole, r * 0.05);
  const edge = (q: number, s: number): Array<[number, number]> => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, k = q * (1 + 0.055 * wob(a, 1.3 + s * 0.012) * Math.min(1, 1.4 - q / r * 0.55)); return [x + k * Math.cos(a), y + k * Math.sin(a)]; });
  let at = start; const R = r * 0.96;
  weekly.forEach((v, i) => {
    const from = at; at += ((v + 22) / total) * (R - start); const w = at - from, mid = (from + at) / 2, hot = i === best;
    if (hot) p.lit(28, () => p.path(edge(mid, i), w * 0.78, p.s.accent, 1, true)); else p.path(edge(mid, i), Math.max(1.2, w * (0.22 + 0.5 * (v / Math.max(1, weekly[best])))), p.s.ink, 0.45 + 0.55 * (v / Math.max(1, weekly[best])), true);
  });
};

// Cities to measure a distance between.
export const CITY: Record<string, [number, number]> = {
  Dubai: [25.2, 55.3], London: [51.5, -0.1], 'New York': [40.7, -74], Singapore: [1.35, 103.8], Sydney: [-33.9, 151.2], 'São Paulo': [-23.5, -46.6], 'Abu Dhabi': [24.45, 54.4], Muscat: [23.6, 58.4], Doha: [25.3, 51.5], Riyadh: [24.7, 46.7], Tehran: [35.7, 51.4], Karachi: [24.9, 67], Mumbai: [19.1, 72.9], Colombo: [6.9, 79.9], Baku: [40.4, 49.9], Tbilisi: [41.7, 44.8], Istanbul: [41, 29], Cairo: [30, 31.2], Athens: [38, 23.7], Nairobi: [-1.3, 36.8], Rome: [41.9, 12.5], Vienna: [48.2, 16.4], Berlin: [52.5, 13.4], Paris: [48.9, 2.35], Madrid: [40.4, -3.7], Lisbon: [38.7, -9.1], Reykjavik: [64.1, -21.9], Oslo: [59.9, 10.8], Casablanca: [33.6, -7.6], Lagos: [6.5, 3.4], 'Cape Town': [-33.9, 18.4], Kathmandu: [27.7, 85.3], Bangkok: [13.8, 100.5], Hanoi: [21, 105.8], 'Hong Kong': [22.3, 114.2], Jakarta: [-6.2, 106.8], Manila: [14.6, 121], Tokyo: [35.7, 139.7], Seoul: [37.6, 127], Perth: [-31.9, 115.9], Darwin: [-12.5, 130.8], Auckland: [-36.8, 174.8], Edinburgh: [55.95, -3.2], Boston: [42.4, -71.1], Montréal: [45.5, -73.6], Chicago: [41.9, -87.6], Miami: [25.8, -80.2], Havana: [23.1, -82.4], Denver: [39.7, -105], 'Mexico City': [19.4, -99.1], 'Los Angeles': [34.1, -118.2], Vancouver: [49.3, -123.1], Honolulu: [21.3, -157.9], Bogotá: [4.7, -74.1], Lima: [-12, -77], Rio: [-22.9, -43.2], 'Buenos Aires': [-34.6, -58.4], Santiago: [-33.4, -70.7], Melbourne: [-37.8, 145], Brisbane: [-27.5, 153], Canberra: [-35.3, 149.1], Brighton: [50.8, -0.14], Philadelphia: [39.95, -75.2], Malacca: [2.2, 102.25],
};
type V = [number, number, number];
const rad = Math.PI / 180, vec = ([la, lo]: [number, number]): V => [Math.cos(la * rad) * Math.cos(lo * rad), Math.cos(la * rad) * Math.sin(lo * rad), Math.sin(la * rad)];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const apart = (a: string, b: string) => Math.acos(Math.min(1, dot(vec(CITY[a]), vec(CITY[b])))) * 6371;
/** The farthest city that the distance reaches, and how far along the way it gets if it reaches none. */
export function reach(from: string, km: number) {
  const far = Object.keys(CITY).filter((c) => c !== from).map((c) => ({ c, d: apart(from, c) })).sort((a, b) => a.d - b.d), got = far.filter((f) => f.d <= km).at(-1);
  return got ? { to: got.c, d: got.d, part: 1 } : { to: far[0].c, d: far[0].d, part: km / far[0].d };
}

/** A globe turned to the journey, with the way there drawn on it. */
export const globe = (from: string, km: number): Ring => (p, x, y, r) => {
  const { to, part } = reach(from, km), A = vec(CITY[from]), B = vec(CITY[to]), ang = Math.acos(Math.min(1, dot(A, B))), R = r * 0.97;
  const on = (t: number): V => { const s = Math.sin(ang) || 1, i = Math.sin((1 - t) * ang) / s, j = Math.sin(t * ang) / s; return [A[0] * i + B[0] * j, A[1] * i + B[1] * j, A[2] * i + B[2] * j]; };
  const m = on(0.5), lo = Math.atan2(m[1], m[0]), la = Math.asin(m[2]) * 0.85, e: V = [-Math.sin(lo), Math.cos(lo), 0], u: V = [-Math.sin(la) * Math.cos(lo), -Math.sin(la) * Math.sin(lo), Math.cos(la)], f: V = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
  const at = (v: V, lift = 1): [number, number, number] => [x + dot(v, e) * R * lift, y - dot(v, u) * R * lift, dot(v, f)];
  p.disc(x, y, R, p.glowRamp(x - R * 0.35, y - R * 0.4, 0, R * 1.5, p.s.colors[p.dark ? 1 : 2] + '99', p.s.colors[0] + 'cc'), 1); p.arc(x, y, R, 0, 1, 2.5, p.s.ink, 0.5);
  for (let i = 0; i < LAND.length; i += 2) { const [a, b, z] = at(vec([LAND[i], LAND[i + 1]])); if (z > 0.02) p.disc(a, b, r * (0.0035 + 0.0065 * z), p.s.ink, 0.35 + 0.6 * z); }
  const bow = (t: number): [number, number] => { const [a, b] = at(on(t), 1 + 0.16 * Math.sin(Math.PI * t) * Math.min(1, ang * 1.6)); return [a, b]; }, steps = (t: number) => Array.from({ length: 61 }, (_, i) => bow((i / 60) * t));
  if (part < 1) p.path(steps(1), 4, p.s.ink, 0.5);
  p.lit(30, () => p.path(steps(part), 10, p.s.accent));
  for (const [t, name] of [[0, from], [1, to]] as const) { const [a, b] = bow(t); p.disc(a, b, 17, p.s.ink); p.disc(a, b, 9, p.s.colors[0]); p.font(34, 700); const [oa] = bow(1 - t), left = a < oa, tw = p.width(name) + 28, tx = Math.max(x - r, Math.min(x + r - tw, left ? a - tw - 22 : a + 22)); p.tile({ x: tx, y: b - 27, w: tw, h: 54 }, 10, p.s.ink); p.text(name, tx + 14, b + 12, 'left', p.s.colors[0]); }
};

/** A sun with one ray a day, as long as the energy used that day. */
export const sun = (rows: DayRow[]): Ring => (p, x, y, r, hole) => {
  const k = rows.map((d) => d.acts.reduce((s, a) => s + (a.kcal ?? 0), 0)), most = Math.max(1, ...k), n = k.length, r0 = Math.max(hole, r * 0.3);
  p.disc(x, y, r, p.glowRamp(x, y, r0 * 0.6, r, p.s.accent + (p.dark ? '77' : '44'), p.s.accent + '00'));
  k.forEach((v, i) => { const t = i / n, len = v ? 0.1 + 0.9 * (v / most) ** 0.55 : 0.012, [a, b] = polar(x, y, r0 * 1.06, t), [e, f] = polar(x, y, r0 * 1.06 + (r - r0 * 1.06) * len, t); p.line(a, b, e, f, Math.max(4.2, (TAU * r0) / n * 1.15), p.ramp(a, b, e, f, p.s.ink, p.s.accent) as unknown as string, v ? 1 : 0.5); });
  if (hole < r * 0.28) p.lit(70, () => p.disc(x, y, r0 * 0.93, p.glowRamp(x - r0 * 0.2, y - r0 * 0.25, 0, r0, p.dark ? '#ffffff' : p.s.accent, p.s.accent)));
};

/** The year's climbing piled up into one mountain, with heights you know beside it. */
export const mountain = (rows: DayRow[]): Art => (p, b) => {
  const up = rows.map((d) => d.acts.reduce((s, a) => s + (a.ascentM ?? 0), 0)); let sum = 0; const cum = up.map((v) => (sum += v)), total = Math.max(1, sum), n = 120, L = 11;
  const marks = ([['Eiffel Tower', 330], ['Burj Khalifa', 828], ['Mont Blanc', 4806], ['Everest', 8849], ['Airliner', 11000], ['Ozone layer', 22000], ['Highest balloon', 41400], ['Space', 100000]] as Array<[string, number]>).filter(([, h]) => h < total * 0.9 && h > total * 0.1).slice(-3);
  const Y = (m: number) => b.y + b.h - (m / total) * b.h * 0.93;
  for (let k = L; k >= 1; k--) {
    const f = k / L, pts: Array<[number, number]> = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, v = cum[Math.min(cum.length - 1, Math.round(t * (cum.length - 1)))]; return [b.x + t * b.w, Y(v * f * (1 - 0.06 * (1 - f) * (1 + wob(t * 9, k * 1.9))))]; });
    p.area([...pts, [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]], p.ramp(0, Y(total * f), 0, b.y + b.h, k % 2 ? p.s.accent : p.s.ink, p.s.colors[0]), p.dark ? 0.2 : 0.16);
    if (k === L) p.lit(26, () => p.path(pts, 9, p.s.accent)); else p.path(pts, 2, p.s.ink, 0.5);
  }
  for (const [name, h] of marks) { const y = Y(h); p.font(29, 650); const tw = p.width(name); p.c.save(); p.c.setLineDash([3, 12]); p.line(b.x + tw + 22, y, b.x + b.w, y, 3, p.s.ink, 0.75); p.c.restore(); p.text(name, b.x, y + 10); }
  const [tx, ty] = [b.x + b.w, Y(total)]; p.lit(30, () => p.disc(tx - 4, ty, 18, p.s.ink));
};
export const shell = (rows: DayRow[]): Ring => (p, x, y, r, hole) => {
  const up = rows.map((d) => d.acts.reduce((s, a) => s + (a.ascentM ?? 0), 0)); let sum = 0; const cum = up.map((v) => (sum += v)), total = Math.max(1, sum);
  monthMarks(p, x, y, r - 14, rows, 26);
  const R = r * 0.9, at = (k: number) => cum.map((v, i) => polar(x, y, hole * 1.06 + (R - hole * 1.06) * (v / total) * k, i / cum.length));
  cum.forEach((v, i) => { if (i % 2) return; const [a, b] = polar(x, y, hole * 1.06, i / cum.length), [e, f] = at(1)[i]; p.line(a, b, e, f, 3, p.s.ink, 0.35 + 0.3 * (v / total)); });
  p.lit(26, () => p.path(at(1), 10, p.s.accent)); const [a, b] = at(1).at(-1)!; p.disc(a, b, 16, p.s.ink);
};

export const burst = (hours: number[]): Ring => (p, x, y, r, hole) => {
  const most = Math.max(...hours), R = r * 0.89, r0 = Math.max(hole * 1.08, R * 0.2), spokes = 72, rows = Math.round(14 * (1 - r0 / R) / 0.8) + 2;
  for (let i = 0; i < spokes; i++) {
    const t = (i / spokes) * 24, k = Math.floor(t), f = t - k, v = (hours[k] * (1 - f) + hours[(k + 1) % 24] * f) / most;
    for (let j = 0; j < rows; j++) { const q = j / (rows - 1), [a, b] = polar(x, y, r0 + (R - r0) * q, i / spokes), on = j < Math.round(v * rows); p.disc(a, b, r * (0.007 + 0.013 * (r0 + (R - r0) * q) / R), on ? (v > 0.75 ? p.s.accent : p.s.ink) : p.s.ink, on ? 1 : 0.24); }
  }
  const fs = Math.min(28, r * 0.085); p.font(fs, 700); for (const [n, t] of [['00', 0], ['06', 0.25], ['12', 0.5], ['18', 0.75]] as const) { const [a, b] = polar(x, y, r - 18, t); p.text(n, a, b + fs * 0.36, 'center'); }
};

/** A flower: one petal for each weekday or month, as long as its share. */
export const petals = (values: number[], names: string[], hi: number): Ring => (p, x, y, r, hole) => {
  const most = Math.max(...values, 1), n = values.length, R = r * 0.86, r0 = Math.max(hole, r * 0.1);
  values.forEach((v, i) => {
    const len = (R - r0) * (0.25 + 0.75 * (v / most)), half = Math.min(len * 0.36, Math.tan(Math.PI / n) * (r0 + len * 0.62) * 0.94), c = p.c;
    c.save(); c.translate(x, y); c.rotate((i / n) * TAU); const shape = (k: number) => { c.beginPath(); c.moveTo(0, -r0); c.bezierCurveTo(-half * 1.3 * k, -r0 - len * 0.35, -half * 1.25 * k, -r0 - len * (0.2 + 0.8 * k), 0, -r0 - len * (0.35 + 0.65 * k)); c.bezierCurveTo(half * 1.25 * k, -r0 - len * (0.2 + 0.8 * k), half * 1.3 * k, -r0 - len * 0.35, 0, -r0); c.closePath(); };
    const g = c.createLinearGradient(0, -r0, 0, -r0 - len); g.addColorStop(0, (i === hi ? p.s.accent : p.s.ink) + '22'); g.addColorStop(1, i === hi ? p.s.accent : p.s.ink + 'e6'); c.fillStyle = g; shape(1); c.fill();
    c.strokeStyle = p.s.colors[0]; c.globalAlpha = 0.5; c.lineWidth = 2.5; for (const k of [0.8, 0.6, 0.4, 0.2]) { shape(k); c.stroke(); } c.restore();
    const [a, b] = polar(x, y, r - 20, i / n); const fs = Math.min(n > 7 ? 28 : 36, r * 0.1); p.font(fs, 700); p.text(names[i], a, b + fs * 0.36, 'center');
  });
};

/** Spheres, as big as the time each sport took, settled against each other. */
export const spheres = (w: Wrap): Art => (p, b) => {
  const list = w.sports.slice(0, 6), tot = list.reduce((s, q) => s + q.hours, 0), k = Math.sqrt((b.w * b.h * 0.5) / (Math.PI * tot)), cap = Math.min(b.w, b.h) * 0.36;
  const q = list.map((s, i) => ({ s, r: Math.max(Math.min(78, cap * 0.42), Math.min(cap, k * Math.sqrt(s.hours))), x: b.x + b.w / 2 + Math.cos(i * 2.4) * b.w * 0.2 * (i ? 1 : 0.4), y: b.y + b.h / 2 + Math.sin(i * 2.4) * b.h * 0.22 * (i ? 1 : 0.4) }));
  for (let it = 0; it < 500; it++) {
    for (let i = 0; i < q.length; i++) { const a = q[i]; a.x += (b.x + b.w / 2 - a.x) * 0.006; a.y += (b.y + b.h / 2 - a.y) * 0.006; for (let j = i + 1; j < q.length; j++) { const c = q[j], dx = c.x - a.x || 0.1, dy = c.y - a.y, d = Math.hypot(dx, dy), o = a.r + c.r + 12 - d; if (o > 0) { const u = (o * 0.5) / d; a.x -= dx * u; a.y -= dy * u; c.x += dx * u; c.y += dy * u; } } }
    for (const a of q) { a.x = Math.max(b.x + a.r, Math.min(b.x + b.w - a.r, a.x)); a.y = Math.max(b.y + a.r, Math.min(b.y + b.h - a.r, a.y)); }
  }
  const dark = p.s.colors[0];
  q.forEach(({ s, r, x, y }, i) => {
    const base = [p.s.ink, p.s.accent, p.s.colors[3], p.s.accent, p.s.ink, p.s.colors[2]][i];
    p.c.save(); p.c.shadowColor = dark; p.c.shadowBlur = r * 0.4 * p.c.getTransform().a; p.disc(x, y, r, base); p.c.restore();
    p.disc(x, y, r, p.glowRamp(x - r * 0.35, y - r * 0.42, r * 0.05, r * 1.35, '#ffffff66', '#ffffff00', dark + '55', dark + 'bb'));
    const name = SPORT_LABEL[s.sport].split(' ')[0], hrs = `${nf(s.hours, s.hours < 10 ? 1 : 0)} h`; p.font(40, 700); const size = Math.min(42, (40 * r * 1.5) / p.width(name));
    if (size >= 24) { p.font(size, 700); const light = lightOf(base) > 0.35 ? dark : '#ffffff'; p.text(name, x, y - 2, 'center', light === dark && !p.dark ? p.s.ink : light); p.font(size * 0.82, 600); p.text(hrs, x, y + size * 0.95, 'center', light === dark && !p.dark ? p.s.ink : light); }
  });
};
const lightOf = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); return 0.2126 * r ** 2.2 + 0.7152 * g ** 2.2 + 0.0722 * b ** 2.2; };
export const shares = (w: Wrap): Ring => (p, x, y, r, hole) => {
  const list = w.sports.slice(0, 6), tot = list.reduce((s, q) => s + q.hours, 0); let t = 0; const step = (r - hole * 1.05) / list.length;
  list.forEach((s, i) => { const part = s.hours / tot, rr = r - step * (i + 0.5), g = 0.75 * (s.hours / list[0].hours); p.arc(x, y, rr, 0, 0.75, step * 0.5, p.s.ink, 0.16, 'butt'); p.arc(x, y, rr, 0, g, step * 0.5, i % 2 ? p.s.ink : p.s.accent, 1, 'butt'); p.font(Math.min(28, step * 0.55), 650); p.text(`${SPORT_LABEL[s.sport].split(' ')[0]} ${Math.round(part * 100)}%`, x - 14, y - rr + step * 0.18, 'right'); t += part; });
};

/** One dot a day, its size how long you moved. The streak is lit. */
export const calendar = (w: Wrap): Art => (p, b) => {
  const days = w.calendar, { from, to } = w.streak; let cols = 1; while (Math.ceil(days.length / cols) * (b.w / cols) > b.h) cols++;
  const cell = b.w / cols, y0 = b.y + (b.h - Math.ceil(days.length / cols) * cell) / 2; let last: [number, number] | null = null;
  const at = (i: number): [number, number] => [b.x + (i % cols + 0.5) * cell, y0 + (Math.floor(i / cols) + 0.5) * cell];
  days.forEach((d, i) => { if (!(from && d.date >= from && d.date <= to)) { last = null; return; } const q = at(i); if (last && last[1] === q[1]) { const l = last; p.lit(24, () => p.line(l[0], l[1], q[0], q[1], cell * 0.82, p.s.accent)); } else p.lit(24, () => p.disc(q[0], q[1], cell * 0.41, p.s.accent)); last = q; });
  days.forEach((d, i) => { const [x, y] = at(i), on = from && d.date >= from && d.date <= to; p.disc(x, y, cell * (d.minutes ? 0.15 + 0.2 * Math.min(1, d.minutes / 110) : 0.06), on ? p.s.colors[0] : p.s.ink, d.minutes ? 1 : 0.55); });
};

/** Every day on one spiral, January in the middle. */
export const spiral = (rows: DayRow[], size: (d: DayRow) => number, hot: (d: DayRow) => boolean): Ring => (p, x, y, r, hole) => {
  const n = rows.length, r0 = Math.max(hole * 1.12, r * 0.1), R = r * 0.95, gap = Math.sqrt((Math.PI * (R * R - r0 * r0)) / n); let a = 0;
  rows.forEach((d, i) => { const q = Math.sqrt(r0 * r0 + ((R * R - r0 * r0) * (i + 0.5)) / n); a += gap / q; const s = size(d), on = hot(d), px = x + q * Math.sin(a), py = y - q * Math.cos(a); if (on) p.lit(16, () => p.disc(px, py, gap * (0.1 + 0.38 * s), p.s.accent)); else p.disc(px, py, gap * (0.1 + 0.38 * s), p.s.ink, 0.35 + 0.6 * s); });
};

const beat = (t: number) => { const u = ((t % 1) + 1) % 1; return Math.exp(-(((u - 0.5) / 0.018) ** 2)) - 0.34 * Math.exp(-(((u - 0.46) / 0.016) ** 2)) - 0.42 * Math.exp(-(((u - 0.545) / 0.02) ** 2)) + 0.16 * Math.exp(-(((u - 0.72) / 0.05) ** 2)) + 0.09 * Math.exp(-(((u - 0.36) / 0.03) ** 2)); };
/** A heartbeat repeated and drifting, like thread. */
export const threads: Art = (p, b) => {
  const n = 30; for (let j = 0; j < n; j++) { const f = j / (n - 1), y = b.y + b.h * (0.34 + 0.6 * f), amp = b.h * 0.33 * Math.sin(Math.PI * (0.12 + f * 0.8)) ** 1.5; p.path(Array.from({ length: 361 }, (_, i) => { const t = i / 360; return [b.x - 100 + t * (b.w + 200), y - amp * beat(t * 2 + 0.1 * Math.sin(f * 3) + f * 0.12) - 14 * Math.sin(t * 6 + f * 4)]; }), 4, j % 7 === 3 ? p.s.accent : p.s.ink, 0.35 + 0.65 * Math.sin(Math.PI * (0.08 + 0.84 * f))); }
};
export const pulse: Ring = (p, x, y, r, hole) => {
  const n = 16, R = r * 0.97; for (let j = 0; j < n; j++) { const f = j / (n - 1), q = hole * 1.08 + (R * 0.83 - hole * 1.08) * f, amp = (R - hole) * 0.42 * (0.3 + 0.7 * f) ; p.path(Array.from({ length: 720 }, (_, i) => polar(x, y, Math.max(hole, Math.min(R, q + amp * 0.62 * beat((i / 720) * 6 + f * 0.22))), i / 720)), 3.5, j % 5 === 2 ? p.s.accent : p.s.ink, 0.35 + 0.65 * f, true); }
};

/** The last two weeks of nights, each an arc on a 24-hour face. The latest is outermost. */
export const nights = (w: Wrap): Ring => (p, x, y, r, hole) => {
  const list = hole > r * 0.3 ? w.sleep.recent.slice(-9) : w.sleep.recent, R = r * 0.88, r0 = Math.max(hole * 1.1, r * 0.22), step = (R - r0) / list.length;
  for (let h = 0; h < 24; h++) { const [a, b] = polar(x, y, R + 10, h / 24), [e, f] = polar(x, y, R + (h % 6 ? 20 : 30), h / 24); p.line(a, b, e, f, h % 6 ? 3 : 5, p.s.ink, h % 6 ? 0.6 : 1); }
  const fs = Math.min(28, r * 0.085); p.font(fs, 700); for (const [n, t] of [['00', 0], ['06', 0.25], ['12', 0.5], ['18', 0.75]] as const) { const [a, b] = polar(x, y, r - 2, t); p.text(n, a, b + fs * (t === 0.5 ? 0.65 : t === 0 ? 0 : 0.36), 'center'); }
  list.forEach((n, i) => { const q = r0 + step * (i + 0.5), from = clockAngle(n.s.start) / 360, len = (n.s.end - n.s.start) / 86400000, deep = (n.s.deepS ?? 0) / 86400, last = i === list.length - 1; p.arc(x, y, q, 0, 1, 1.5, p.s.ink, 0.25); const draw = () => p.arc(x, y, q, from, from + len, step * 0.66, last ? p.s.accent : p.s.ink, last ? 1 : 0.5 + 0.45 * (i / list.length)); if (last) p.lit(20, draw); else draw(); if (deep) p.arc(x, y, q, from + 0.015, from + 0.015 + deep, step * 0.28, p.s.colors[0], 0.75); });
};

export const ridges = (months: number[]): Art => (p, b) => {
  const most = Math.max(...months, 1), n = months.length, step = (b.h * 0.72) / (n - 1), top = months.indexOf(most);
  for (let j = 0; j < n; j++) {
    const y = b.y + b.h * 0.27 + j * step, amp = b.h * (0.05 + 0.25 * (months[j] / most)), pts: Array<[number, number]> = Array.from({ length: 201 }, (_, i) => { const t = i / 200, env = Math.sin(Math.PI * t) ** 1.6, k = 0.55 * Math.abs(Math.sin(t * 9 + j * 2.1)) + 0.3 * Math.abs(Math.sin(t * 21 + j * 5.3)) + 0.15 * Math.abs(Math.sin(t * 47 + j)); return [b.x + t * b.w, y - amp * env * k * 1.4]; });
    const under = Math.min(b.y + b.h, y + step * 1.6); p.area([...pts, [b.x + b.w, under], [b.x, under]], p.ramp(0, y - amp, 0, y + step * 1.4, p.s.colors[p.dark ? 2 : 1], p.s.colors[0]), 0.85);
    p.path(pts, j === top ? 8 : 4, j === top ? p.s.accent : p.s.ink);
  }
};

/** The hours a long session took, on an ordinary clock face. */
export const watchArc = (a: Activity): Ring => (p, x, y, r, hole) => {
  const R = r * 0.97, t0 = (a.start % 43200000) / 43200000, len = a.durationS / 43200, mid = (hole * 1.12 + R * 0.86) / 2, w = (R * 0.86 - hole * 1.12) * 0.72;
  for (let m = 0; m < 60; m++) { const big = m % 5 === 0, [e, f] = polar(x, y, R, m / 60), [g, h] = polar(x, y, R * (big ? 0.91 : 0.95), m / 60); p.line(e, f, g, h, big ? 8 : 3, p.s.ink, big ? 1 : 0.7); }
  p.arc(x, y, mid, 0, 1, w, p.s.ink, 0.14, 'butt');
  for (let turn = Math.floor(len), k = 0; k <= turn; k++) p.lit(30, () => p.arc(x, y, mid, t0, t0 + Math.min(1, len - k), w / (1 + k * 0.6), k % 2 ? p.s.ink : p.s.accent, 1, 'butt'));
  const [e, f] = polar(x, y, mid - w / 2, t0), [g, h] = polar(x, y, mid + w / 2, t0); p.line(e, f, g, h, 8, p.s.ink);
  p.font(30, 700); for (const [time, t] of [[a.start, t0], [a.start + a.durationS * 1000, t0 + len]] as const) { const [tx, ty] = polar(x, y, mid, t + (t === t0 ? 0.022 : -0.022) * (len > 0.12 ? 1 : 0)); if (len > 0.12) { p.c.save(); p.c.translate(tx, ty); const turn = (t % 1) * TAU; p.c.rotate(turn > Math.PI ? turn + Math.PI / 2 : turn - Math.PI / 2); p.font(28, 700); p.text(clockOf((time % 86400000) / 60000), 0, 10, 'center', p.s.colors[0]); p.c.restore(); } }
};

/** Two numbers to set side by side, as two ladders. */
export const ladders = (f: Finding): Art => (p, b) => {
  const most = Math.max(f.a.v, f.b.v), low = Math.min(f.a.v, f.b.v), floor = low > most * 0.6 ? low - (most - low) * 1.6 : 0, span = Math.max(48, b.h - 170), n = Math.max(8, Math.round(span / 19)), w = (b.w - 50) / 2, gap = span / n;
  [f.a, f.b].forEach((s, i) => {
    const x = b.x + i * (w + 50), lit = Math.round(n * Math.max(0.06, (s.v - floor) / (most - floor)) * 0.96), color = i ? p.s.ink : p.s.accent;
    for (let k = 0; k < n; k++) { const on = k < lit, y = b.y + b.h - 66 - k * gap, skew = Math.sin(k * 0.5 + i * 2) * 10; p.line(x + 8, y + skew * 0.3, x + w - 8, y - skew * 0.3, on ? gap * 0.5 : 2.5, on ? color : p.s.ink, on ? 0.45 + 0.55 * (k / lit) : 0.35); }
    const fit = p.fit(s.show, w * 0.72, 92); p.text(s.show, x, b.y + b.h - 66 - lit * gap - 14, 'left', color); void fit; p.font(30, 650); p.text(s.label, x, b.y + b.h - 8);
  });
};
export const versusRing = (f: Finding): Ring => (p, x, y, r, hole) => {
  const most = Math.max(f.a.v, f.b.v), step = (r - hole * 1.08) / 2;
  [f.a, f.b].forEach((s, i) => { const q = r - step * (i + 0.5), color = i ? p.s.ink : p.s.accent; for (let k = 0; k < 72; k++) { const on = k / 72 <= (s.v / most) * 0.985, [a, b] = polar(x, y, q - step * 0.34, k / 72), [e, g] = polar(x, y, q + step * 0.34, k / 72); p.line(a, b, e, g, on ? 10 : 3, on ? color : p.s.ink, on ? 1 : 0.35); } });
};

/** A route, coloured by height, with a mark at every fifth of the way. */
export const trail = (points: Route['points'], distanceM: number): Art => (p, b) => {
  const q = flat(points), xs = q.map((v) => v[0]), ys = q.map((v) => v[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 || 1, h = Math.max(...ys) - y0 || 1, e = points.map((v) => v[2]).filter((v) => !Number.isNaN(v));
  const tall = e.length > points.length * 0.8 && b.h > 220, foot = tall ? Math.min(190, b.h * 0.22) : 0, padY = b.h < 220 ? 16 : 34, B = { x: b.x + 34, y: b.y + padY, w: Math.max(40, b.w - 68), h: Math.max(40, b.h - foot - (b.h < 220 ? padY * 2 : 130)) }, k = Math.min(B.w / w, B.h / h), ox = B.x + (B.w - w * k) / 2, oy = B.y + (B.h - h * k) / 2, pts = q.map(([x, y]): [number, number] => [ox + (x - x0) * k, oy + (y - y0) * k]);
  // contour lines: the route's own outline, spreading out like ground round a hill
  p.c.save(); const cx = pts.reduce((s, v) => s + v[0], 0) / pts.length, cy = pts.reduce((s, v) => s + v[1], 0) / pts.length; p.c.beginPath(); p.c.rect(b.x - 100, b.y - 200, b.w + 200, b.h + 240); p.c.clip();
  const far = Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * TAU; let best = 0; for (const [x, y] of pts) { const dx = x - cx, dy = y - cy, along = dx * Math.cos(a) + dy * Math.sin(a); best = Math.max(best, along); } return best; });
  for (let j = 1; j <= 9; j++) p.path(far.map((d, i): [number, number] => { const a = (i / 72) * TAU, v = d + j * 46 + 16 * j * wob(a, j * 0.35); return [cx + v * Math.cos(a), cy + v * Math.sin(a)]; }), 2.5, p.s.ink, 0.34 - j * 0.026, true);
  p.c.restore();
  p.path(pts, 30, p.s.colors[0], 0.7); const lo = tall ? Math.min(...e) : 0, hi = tall ? Math.max(...e) : 1;
  p.lit(26, () => p.path(pts, 13, p.s.accent));
  if (tall) for (let i = 1; i < pts.length; i++) { const v = (points[i][2] - lo) / Math.max(1, hi - lo); if (v > 0.45) p.line(...pts[i - 1], ...pts[i], 13, p.s.ink, (v - 0.45) / 0.55); }
  let at = 0, next = 1; const step = niceStep(distanceM / 1000 / 5); const len = q.map((v, i) => (at += i ? Math.hypot(v[0] - q[i - 1][0], v[1] - q[i - 1][1]) : 0)), scale = distanceM / 1000 / Math.max(1, at);
  len.forEach((d, i) => { if (d * scale >= next * step) { const [x, y] = pts[i]; p.disc(x, y, 24, p.s.ink); p.font(26, 750); p.text(nf(next * step, step < 1 ? 1 : 0), x, y + 9, 'center', p.s.colors[0]); next++; } });
  const [sx, sy] = pts[0]; p.disc(sx, sy, 20, p.s.ink); p.disc(sx, sy, 10, p.s.accent);
  if (tall) { // the same route from the side
    const n = 120, y1 = b.y + b.h - 10, side: Array<[number, number]> = Array.from({ length: n + 1 }, (_, i) => { const want = (i / n) * at; let j = len.findIndex((d) => d >= want); if (j < 0) j = len.length - 1; return [b.x + (i / n) * b.w, y1 - ((points[j][2] - lo) / Math.max(1, hi - lo)) * foot * 0.8]; });
    p.area([...side, [b.x + b.w, y1], [b.x, y1]], p.ramp(0, y1 - foot, 0, y1, p.s.accent + 'cc', p.s.accent + '11')); p.path(side, 6, p.s.ink); p.font(28, 650); const peak = side.reduce((m, v) => (v[1] < m[1] ? v : m)); p.text(`${nf(hi)} m`, Math.max(b.x + 60, Math.min(b.x + b.w - 60, peak[0])), peak[1] - 18, 'center');
  }
};
const niceStep = (v: number) => { const p = 10 ** Math.floor(Math.log10(Math.max(0.1, v))); return [1, 2, 5, 10].map((k) => k * p).find((k) => k >= v * 0.8)!; };
export const trailRing = (points: Route['points'], distanceM: number): Ring => (p, x, y, r) => { // no hole: the route sits where the number would
  const km = distanceM / 1000; for (let i = 0; i < 60; i++) { const [a, b] = polar(x, y, r * 0.97, i / 60), [e, f] = polar(x, y, r * (i % 5 ? 0.94 : 0.91), i / 60); p.line(a, b, e, f, i % 5 ? 3 : 7, p.s.ink, i % 5 ? 0.6 : 1); } void km;
  const q = points.map((v): Route['points'][number] => [v[0], v[1], NaN]); trail(q, distanceM)(p, { x: x - r * 0.66, y: y - r * 0.62, w: r * 1.32, h: r * 1.3 });
};

/** Every route at once, each in its own square, longest first. */
export const atlas = (routes: Route[]): Art => (p, b) => {
  const list = routes.slice(0, 30); let cols = 1; while (Math.ceil(list.length / cols) * (b.w / cols) > b.h) cols++;
  const cell = b.w / cols, rows = Math.ceil(list.length / cols), y0 = b.y + (b.h - rows * cell) / 2;
  list.forEach((r, i) => { const q = flat(r.points), xs = q.map((v) => v[0]), ys = q.map((v) => v[1]), mx = (Math.max(...xs) + Math.min(...xs)) / 2, my = (Math.max(...ys) + Math.min(...ys)) / 2, k = (cell * 0.72) / Math.max(1, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)), cx = b.x + (i % cols + 0.5) * cell, cy = y0 + (Math.floor(i / cols) + 0.5) * cell, pts = q.map(([x, y]): [number, number] => [cx + (x - mx) * k, cy + (y - my) * k]); if (i) p.path(pts, Math.max(4, cell * 0.032), p.s.ink); else p.lit(22, () => p.path(pts, Math.max(6, cell * 0.05), p.s.accent)); p.disc(...pts[0], Math.max(5, cell * 0.035), p.s.accent); });
};

export const dayDial = (d: DayRow, u: ReturnType<typeof usualBefore>): Ring => (p, x, y, r, hole) => {
  const span = r - hole, R = hole + span * 0.66, w = span * 0.24;
  for (let i = 0; i < 96; i++) { const big = i % 4 === 0, [a, b] = polar(x, y, r * 0.99, i / 96), [e, f] = polar(x, y, r * (big ? 0.94 : 0.965), i / 96); p.line(a, b, e, f, big ? 6 : 3, p.s.ink, big ? 1 : 0.6); }
  p.arc(x, y, R, 0, 1, w, p.s.ink, 0.18);
  if (d.sleep) p.arc(x, y, R, clockAngle(d.sleep.start) / 360, clockAngle(d.sleep.start) / 360 + (d.sleep.end - d.sleep.start) / 86400000, w, p.s.accent);
  for (const a of d.acts) { const f = clockAngle(a.start) / 360; p.lit(22, () => p.arc(x, y, R, f, f + Math.max(0.006, a.durationS / 86400), w, p.s.ink), p.s.ink); }
  const rings: Array<[number | undefined, number | undefined, string]> = [[d.minutes, u.minutes ?? 45, p.s.ink], [d.steps, u.steps, p.s.accent], [d.sleepH, u.sleepH, p.s.ink]], step = (span * 0.44) / 3;
  rings.forEach(([v, of, color], i) => { const q = hole + span * 0.46 - step * (i + 0.2), s = v && of ? v / of : 0; p.arc(x, y, q, 0, 1, step * 0.6, color, 0.22); if (s > 0.02) p.arc(x, y, q, 0, Math.min(0.999, s), step * 0.6, color); });
};
export const weekdayNames = DOW.map((d) => d[0]);
