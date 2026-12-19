// The pictures. Each one is a label, a very large number, a sentence and one
// piece of art, laid out for any of the four sizes and drawn on a canvas.

import { INK } from '../day/Dials';
import { clockAngle, usualBefore } from '../lib/day';
import { daySentence } from '../lib/say';
import type { Finding } from '../lib/insight';
import { clockOf, dateLabel, DOW, hm, MONTHS, pace, SPORT_LABEL, type Wrap } from '../lib/wrap';
import { biggestWeek, groupOf, type DayRow } from '../lib/year';
import { icon } from './icons';
import { paintBackground, type Scheme } from './shader';

export type Shape = 'full' | 'rounded' | 'arch' | 'dip';
export type Format = { id: string; name: string; w: number; h: number };
export const FORMATS: Format[] = [
  { id: 'story', name: 'Story', w: 1080, h: 1920 }, { id: 'portrait', name: 'Portrait', w: 1080, h: 1350 },
  { id: 'square', name: 'Square', w: 1080, h: 1080 }, { id: 'wide', name: 'Wide', w: 1920, h: 1080 },
];
export const SHAPES: Array<{ id: Shape; name: string }> = [{ id: 'full', name: 'Full' }, { id: 'rounded', name: 'Rounded' }, { id: 'arch', name: 'Arch' }, { id: 'dip', name: 'Dip' }];

export type Look = { scheme: Scheme; format: Format; shape: Shape; seed: number; words: boolean; unit: number; photo?: CanvasImageSource & { width: number; height: number } };
export type Source = { w: Wrap; rows: DayRow[]; all: DayRow[]; index: number; found: Finding[] };

type Box = { x: number; y: number; w: number; h: number };
type Art = (p: Pen, b: Box) => void;
type Content = { label: string; big: string; after?: string; say: string; art?: Art; headline?: boolean };
export type Poster = { id: string; name: string; scheme: string; units?: string[]; when: (s: Source) => boolean; make: (s: Source, unit: number) => Content };

const nf = (n: number, d = 0) => n.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d });
const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e5 ? `${Math.round(n / 1000)}K` : nf(n));
const TALL = `'League Gothic Variable', 'Arial Narrow', sans-serif`, SANS = `'Archivo Variable', system-ui, sans-serif`;

export const fontsReady = () => Promise.all([document.fonts.load(`400 40px ${TALL}`), document.fonts.load(`700 expanded 40px ${SANS}`), document.fonts.load(`500 40px ${SANS}`)]);

class Pen {
  constructor(public c: CanvasRenderingContext2D, public s: Scheme) {}
  font(size: number, kind: 'tall' | 'wide' | 'text' = 'text', weight = 600) { this.c.font = kind === 'tall' ? `400 ${size}px ${TALL}` : kind === 'wide' ? `${weight} expanded ${size}px ${SANS}` : `${weight} ${size}px ${SANS}`; }
  text(t: string, x: number, y: number, align: CanvasTextAlign = 'left', color = this.s.ink, alpha = 1) { const c = this.c; c.save(); c.globalAlpha *= alpha; c.fillStyle = color; c.textAlign = align; c.fillText(t, x, y); c.restore(); }
  /** Wide capitals with air between them. Drawn letter by letter, because not every browser can space canvas text. */
  caps(t: string, x: number, y: number, size: number, align: 'left' | 'center' | 'right' = 'left', alpha = 1, color = this.s.ink) {
    this.font(size, 'wide', 700);
    const chars = [...t.toUpperCase()], gap = size * 0.09, ws = chars.map((k) => this.c.measureText(k).width + gap), total = ws.reduce((a, b) => a + b, 0) - gap;
    let at = align === 'left' ? x : align === 'center' ? x - total / 2 : x - total;
    chars.forEach((k, i) => { this.text(k, at, y, 'left', color, alpha); at += ws[i]; });
    return total;
  }
  ring(x: number, y: number, r: number, from: number, to: number, w: number, color: string | CanvasGradient, alpha = 1) { const c = this.c, k = Math.PI / 180; c.save(); c.globalAlpha *= alpha; c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.arc(x, y, r, (from - 90) * k, (to - 90) * k); c.stroke(); c.restore(); }
  disc(x: number, y: number, r: number, color = this.s.ink, alpha = 1) { const c = this.c; c.save(); c.globalAlpha *= alpha; c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.restore(); }
  pill(x: number, y: number, w: number, h: number, fill: string | CanvasGradient, alpha = 1, r = Math.min(w, h) / 2) { const c = this.c; c.save(); c.globalAlpha *= alpha; c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); c.restore(); }
  /** A dot with light round it. */
  glow(x: number, y: number, r: number) { const c = this.c; c.save(); c.shadowColor = this.s.accent; c.shadowBlur = this.dark ? r * 4 : 0; this.disc(x, y, r, this.s.accent); this.disc(x, y, r * 0.55, this.dark ? '#fff' : this.s.ink); c.restore(); }
  get dark() { return this.s.kind === 'glow' || this.s.kind === 'flow'; }
  lines(t: string, width: number) { const out: string[] = []; let line = ''; for (const word of t.split(' ')) { const next = line ? `${line} ${word}` : word; if (line && this.c.measureText(next).width > width) { out.push(line); line = word; } else line = next; } if (line) out.push(line); return out; }
}

const squareIn = (b: Box) => { const r = Math.min(b.w, b.h) / 2; return { x: b.x + b.w / 2, y: b.y + b.h / 2, r }; };

// ------------------------------------------------------------------ the art

/** A grid of one small picture, as many as it takes. The last one is partly filled. */
const many = (name: string, n: number): Art => (p, b) => {
  const each = n > 600 ? Math.ceil(n / 600 / 5) * 5 : 1, shown = n / each, count = Math.max(1, Math.ceil(shown));
  const area = { ...b, h: each > 1 ? b.h - 50 : b.h };
  let cols = 1; while (Math.ceil(count / cols) * (area.w / cols) > area.h) cols++;
  const cell = Math.min(area.w / cols, 330), rows = Math.ceil(count / cols), size = cell * (count > 150 ? 0.84 : 0.8), y0 = area.y + area.h - rows * cell;
  const img = icon(name, p.s.ink, size * 1.5);
  for (let i = 0; i < count; i++) {
    const x = area.x + (i % cols) * cell, y = y0 + Math.floor(i / cols) * cell, part = Math.min(1, shown - i);
    p.c.globalAlpha = part < 1 ? 0.22 : 0.94; p.c.drawImage(img, x, y, size, size);
    if (part < 1) { p.c.globalAlpha = 0.94; p.c.drawImage(img, 0, 0, img.width * part, img.height, x, y, size * part, size); }
  }
  p.c.globalAlpha = 1;
  if (each > 1) { p.font(28); p.text(`Each one stands for ${each}`, b.x, b.y + b.h - 4, 'left', p.s.ink, 0.75); }
};

const burst = (hours: number[]): Art => (p, b) => {
  const q = squareIn(b), r = q.r - 52, most = Math.max(...hours), spokes = 72;
  for (let i = 0; i < spokes; i++) {
    const t = (i / spokes) * 24, k = Math.floor(t), f = t - k, v = ((hours[k] * (1 - f) + hours[(k + 1) % 24] * f) / most), a = (i / spokes) * 2 * Math.PI - Math.PI / 2;
    for (let j = 0; j < 14; j++) {
      const d = r * (0.24 + (j / 13) * 0.76), lit = j < Math.round(v * 14);
      p.disc(q.x + d * Math.cos(a), q.y + d * Math.sin(a), (0.35 + (j / 13) * 0.65) * r * 0.026, p.s.ink, lit ? 1 : 0.16);
    }
  }
  p.caps('12 am', q.x, q.y - r - 26, 24, 'center', 0.9); p.caps('12 pm', q.x, q.y + r + 46, 24, 'center', 0.9);
  p.caps('6', q.x + r + 34, q.y + 8, 24, 'center', 0.9); p.caps('18', q.x - r - 34, q.y + 8, 24, 'center', 0.9);
};

const bars = (values: number[], names: string[], hi: number): Art => (p, b) => {
  const most = Math.max(...values), gap = b.w / values.length, w = Math.min(gap * 0.74, 130), h = b.h - 62, top = b.y;
  values.forEach((v, i) => {
    const x = b.x + gap * i + (gap - w) / 2, len = Math.max(w, (v / most) * h), y = top + h - len, g = p.c.createLinearGradient(0, y, 0, top + h);
    g.addColorStop(0, i === hi ? p.s.ink : p.s.accent); g.addColorStop(1, p.s.accent + '22');
    p.pill(x, y, w, len, g); p.caps(names[i], x + w / 2, top + h + 50, 28, 'center', i === hi ? 1 : 0.65);
  });
};

/** A heartbeat repeated and drifting, like thread. */
const waves: Art = (p, b) => {
  const c = p.c, n = 26; c.save(); c.lineWidth = 3.5; c.strokeStyle = p.s.ink; c.lineJoin = 'round';
  const beat = (t: number) => { const u = ((t % 1) + 1) % 1; return Math.exp(-(((u - 0.5) / 0.018) ** 2)) - 0.34 * Math.exp(-(((u - 0.46) / 0.016) ** 2)) - 0.42 * Math.exp(-(((u - 0.545) / 0.02) ** 2)) + 0.16 * Math.exp(-(((u - 0.72) / 0.05) ** 2)) + 0.09 * Math.exp(-(((u - 0.36) / 0.03) ** 2)); };
  for (let j = 0; j < n; j++) {
    const f = j / (n - 1), y = b.y + b.h * (0.3 + 0.62 * f), amp = b.h * 0.29 * Math.sin(Math.PI * (0.12 + f * 0.8)) ** 1.5;
    c.globalAlpha = 0.16 + 0.8 * Math.sin(Math.PI * (0.08 + 0.84 * f)); c.beginPath();
    for (let i = 0; i <= 360; i++) { const t = i / 360; c.lineTo(b.x - 100 + t * (b.w + 200), y - amp * beat(t * 2 + 0.1 * Math.sin(f * 3) + f * 0.12) - 14 * Math.sin(t * 6 + f * 4)); }
    c.stroke();
  }
  c.restore();
};

const ridges = (months: number[]): Art => (p, b) => {
  const c = p.c, most = Math.max(...months, 1), n = 12, step = (b.h * 0.72) / (n - 1);
  for (let j = 0; j < n; j++) {
    const y = b.y + b.h * 0.27 + j * step, amp = b.h * (0.05 + 0.25 * (months[j] / most));
    c.save(); c.beginPath();
    for (let i = 0; i <= 200; i++) { const t = i / 200, env = Math.sin(Math.PI * t) ** 1.6, k = 0.55 * Math.abs(Math.sin(t * 9 + j * 2.1)) + 0.3 * Math.abs(Math.sin(t * 21 + j * 5.3)) + 0.15 * Math.abs(Math.sin(t * 47 + j)); c.lineTo(b.x + t * b.w, y - amp * env * k * 1.4); }
    const under = Math.min(b.y + b.h, y + step * 1.6); c.lineTo(b.x + b.w, under); c.lineTo(b.x, under); c.closePath();
    const g = c.createLinearGradient(0, y - amp, 0, y + step * 1.4); g.addColorStop(0, p.s.colors[1]); g.addColorStop(1, p.s.colors[0]); c.fillStyle = g; c.globalAlpha = 0.8; c.fill(); c.restore();
    c.save(); c.strokeStyle = p.s.ink; c.lineWidth = 4; c.beginPath();
    for (let i = 0; i <= 200; i++) { const t = i / 200, env = Math.sin(Math.PI * t) ** 1.6, k = 0.55 * Math.abs(Math.sin(t * 9 + j * 2.1)) + 0.3 * Math.abs(Math.sin(t * 21 + j * 5.3)) + 0.15 * Math.abs(Math.sin(t * 47 + j)); c.lineTo(b.x + t * b.w, y - amp * env * k * 1.4); }
    c.stroke(); c.restore();
  }
};

/** One dot a day; its size is how long you moved. */
const calendar = (days: Wrap['calendar'], from: string, to: string): Art => (p, b) => {
  let cols = 1; while (Math.ceil(days.length / cols) * (b.w / cols) > b.h) cols++;
  const cell = b.w / cols, y0 = b.y + (b.h - Math.ceil(days.length / cols) * cell) / 2;
  days.forEach((d, i) => {
    const x = b.x + (i % cols + 0.5) * cell, y = y0 + (Math.floor(i / cols) + 0.5) * cell, on = from && d.date >= from && d.date <= to;
    if (on) p.disc(x, y, cell * 0.46, p.s.accent);
    p.disc(x, y, cell * (d.minutes ? 0.16 + 0.2 * Math.min(1, d.minutes / 110) : 0.07), on ? p.s.frame : p.s.ink, on ? 1 : d.minutes ? 0.92 : 0.4);
  });
};

const nights = (w: Wrap): Art => (p, b) => {
  const list = w.sleep.recent, at = (ms: number) => (((ms % 86400000) / 3600000 + 6) % 24); // hours since 18:00
  const lo = Math.min(...list.map((n) => at(n.s.start))) - 0.4, hi = Math.max(...list.map((n) => at(n.s.end))) + 0.4, inset = 84, gap = (b.w - inset) / list.length, h = b.h - 56;
  for (let k = Math.ceil(lo); k <= hi; k += 2) { const y = b.y + ((k - lo) / (hi - lo)) * h; p.pill(b.x, y, b.w, 2, p.s.ink, 0.2); p.font(24); p.text(clockOf((k + 18) * 60), b.x, y - 8, 'left', p.s.ink, 0.6); }
  list.forEach((n, i) => {
    const y0 = b.y + ((at(n.s.start) - lo) / (hi - lo)) * h, y1 = b.y + ((at(n.s.end) - lo) / (hi - lo)) * h, g = p.c.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, p.s.accent); g.addColorStop(1, p.s.ink);
    p.pill(b.x + inset + gap * i + gap * 0.17, y0, gap * 0.66, y1 - y0, g);
    p.caps(DOW[(new Date(n.s.date).getUTCDay() + 6) % 7][0], b.x + inset + gap * (i + 0.5), b.y + h + 46, 22, 'center', 0.7);
  });
};

const mix = (w: Wrap): Art => (p, b) => {
  const list = w.sports.slice(0, b.h < 420 ? 4 : 6), most = list[0].hours, row = Math.min(b.h / list.length, 160), h = row * 0.6, y0 = b.y + b.h - row * list.length;
  list.forEach((s, i) => {
    const y = y0 + i * row, len = Math.max(h, (s.hours / most) * b.w), g = p.c.createLinearGradient(b.x, 0, b.x + len, 0);
    g.addColorStop(0, p.s.accent); g.addColorStop(1, p.s.ink); p.pill(b.x, y, len, h, g, 1 - i * 0.07);
    const size = Math.min(34, h * 0.42); p.font(size, 'text', 650); const t = `${SPORT_LABEL[s.sport]}  ${nf(s.hours, s.hours < 10 ? 1 : 0)} h`, tw = p.c.measureText(t).width;
    const inside = tw + h < len; p.text(t, inside ? b.x + h * 0.5 : b.x + len + 18, y + h / 2 + size * 0.36, 'left', inside ? (p.dark ? '#141210' : '#ffffff') : p.s.ink);
  });
};

/** The route of one long session: a line with a light at the end. */
const longRun = (w: Wrap): Art => (p, b) => {
  const c = p.c, pts = Array.from({ length: 160 }, (_, i) => { const t = i / 159; return [b.x + t * b.w * 0.94, b.y + b.h * (0.62 - 0.22 * Math.sin(t * 5.2 + 0.4) - 0.13 * Math.sin(t * 11.7) - 0.16 * t + 0.05 * Math.sin(t * 29))]; });
  const g = c.createLinearGradient(b.x, 0, b.x + b.w, 0); g.addColorStop(0, p.s.ink + '10'); g.addColorStop(1, p.s.ink);
  c.save(); c.strokeStyle = g; c.lineWidth = 12; c.lineCap = c.lineJoin = 'round'; c.beginPath(); pts.forEach(([x, y]) => c.lineTo(x, y)); c.stroke();
  c.restore(); const [x, y] = pts[159]; p.glow(x, y, 26);
  if (w.farthest && b.h > 380) { p.caps(dateLabel(w.longest!.start), b.x, b.y + b.h - 8, 26, 'left', 0.8); }
};

const dayDial = (d: DayRow, u: ReturnType<typeof usualBefore>): Art => (p, b) => {
  const q = squareIn(b), k = q.r / 250, R = 190 * k, ink = p.s.ink;
  for (let i = 0; i < 96; i++) { const a = (i / 96) * 2 * Math.PI, big = i % 4 === 0, r0 = 243 * k, r1 = (big ? 228 : 236) * k; p.c.save(); p.c.globalAlpha = big ? 0.9 : 0.4; p.c.strokeStyle = ink; p.c.lineWidth = (big ? 3 : 1.5) * k; p.c.beginPath(); p.c.moveTo(q.x + r0 * Math.sin(a), q.y - r0 * Math.cos(a)); p.c.lineTo(q.x + r1 * Math.sin(a), q.y - r1 * Math.cos(a)); p.c.stroke(); p.c.restore(); }
  p.ring(q.x, q.y, R, 0, 360, 34 * k, ink, 0.12);
  if (d.sleep) p.ring(q.x, q.y, R, clockAngle(d.sleep.start), clockAngle(d.sleep.start) + ((d.sleep.end - d.sleep.start) / 86400000) * 360, 34 * k, p.s.accent);
  for (const a of d.acts) { const f = clockAngle(a.start); p.ring(q.x, q.y, R, f, f + Math.max(2, (a.durationS / 86400) * 360), 34 * k, ink); }
  const rings: Array<[number | undefined, number | undefined, string]> = [[d.minutes, u.minutes ?? 45, ink], [d.steps, u.steps, ink], [d.sleepH, u.sleepH, p.s.accent]];
  rings.forEach(([v, of, color], i) => { const r = (148 - i * 22) * k, s = v && of ? v / of : 0; p.ring(q.x, q.y, r, 0, 360, 14 * k, color, 0.16); if (s > 0.02) p.ring(q.x, q.y, r, 0, Math.min(359.9, s * 360), 14 * k, color, 1 - i * 0.1 * (i === 1 ? 2 : 0)); });
  p.font(92 * k, 'tall'); p.text(d.minutes >= 60 ? hm(d.minutes / 60).replace('h ', ':').replace('m', '') : d.minutes ? String(Math.round(d.minutes)) : 'Rest', q.x, q.y + 26 * k, 'center');
  p.font(17 * k); p.text(d.minutes >= 60 ? 'hours moving' : d.minutes ? 'minutes moving' : 'day', q.x, q.y + 54 * k, 'center', ink, 0.85);
};

const versus = (f: Finding): Art => (p, b) => {
  const most = Math.max(f.a.v, f.b.v), w = Math.min(b.w * 0.42, 340), h = b.h - 70;
  [f.a, f.b].forEach((s, i) => {
    const x = b.x + i * (w + b.w * 0.06), len = Math.max(w * 0.8, (s.v / most) * h), y = b.y + h - len, g = p.c.createLinearGradient(0, y, 0, b.y + h);
    g.addColorStop(0, i ? p.s.accent : p.s.ink); g.addColorStop(1, (i ? p.s.accent : p.s.ink) + '30');
    p.pill(x, y, w, len, g, 1, 46); let size = 120; p.font(size, 'tall'); while (p.c.measureText(s.show).width > w - 56) p.font(--size, 'tall');
    p.text(s.show, x + 28, y + size * 0.92 + 16, 'left', p.dark ? '#14110f' : '#ffffff'); p.font(28); p.text(s.label, x, b.y + h + 48, 'left', p.s.ink, 0.9);
  });
};

const table = (w: Wrap): Art => (p, b) => {
  const items: Array<[string, string]> = [['Sessions', nf(w.count)], ...(w.km > 1 ? [['Kilometres', nf(w.km)] as [string, string]] : []), ...(w.ascent > 100 ? [['Metres climbed', nf(w.ascent)] as [string, string]] : []), ...(w.steps.days ? [['Steps a day', nf(w.steps.avg)] as [string, string]] : []), ...(w.sleep.nights ? [['Asleep a night', hm(w.sleep.avg)] as [string, string]] : []), ['Best streak', `${w.streak.length} days`]];
  const n = Math.min(items.length, Math.max(3, Math.floor(b.h / 96))), row = Math.min(b.h / n, 180), size = Math.min(row * 0.86, 140), y0 = b.y + b.h - row * n;
  items.slice(0, n).forEach(([k, v], i) => { const y = y0 + (i + 1) * row; p.pill(b.x, y - row, b.w, 2, p.s.ink, 0.35, 0); p.caps(k, b.x, y - row * 0.2, 26, 'left', 0.85); p.font(size, 'tall'); p.text(v, b.x + b.w, y - row * 0.14, 'right'); });
};

// ------------------------------------------------------------------ the list

const NOUN: Record<string, string> = { run: 'run', ride: 'ride', walk: 'walk', hike: 'hike', swim: 'swim', strength: 'strength session', yoga: 'yoga session' };
const span = (w: Wrap) => (w.period.key === 'last12' ? 'the last 12 months' : w.period.label);
const DISTANCE = [['marathons', 'medal', 42.195], ['laps of a running track', 'track', 0.4], ['trips from Dubai to Abu Dhabi', 'pin', 140]] as const;
const FOOD = [['slices of pizza', 'pizza', 285], ['burgers', 'burger', 540], ['doughnuts', 'doughnut', 260], ['bananas', 'banana', 105], ['bubble teas', 'tea', 350]] as const;
const CLIMB = [['Burj Khalifas', 'burj', 828], ['Everests', 'mountain', 8849], ['Eiffel Towers', 'eiffel', 330]] as const;
const count = (n: number) => (n < 20 ? nf(n, 1) : nf(n));

export const POSTERS: Poster[] = [
  { id: 'day', name: 'This day', scheme: 'ember', when: (s) => s.all.length > 0, make: ({ all, index }) => {
    const d = all[index], t = new Date(d.t), u = usualBefore(all, index);
    return { label: DOW[(t.getUTCDay() + 6) % 7], big: `${t.getUTCDate()} ${MONTHS[t.getUTCMonth()].slice(0, 3)}`, say: daySentence(d, u), art: dayDial(d, u) };
  } },
  { id: 'hours', name: 'Hours', scheme: 'ember', when: (s) => s.w.count > 0, make: ({ w, rows }) => {
    const by = w.months.map((h, i) => [h, i]).filter(([h]) => h > 0);
    return { label: `Time moving, ${span(w)}`, big: w.hours < 10 ? hm(w.hours) : nf(w.hours), after: w.hours < 10 ? '' : 'hours', say: `${MONTHS[w.bestMonth]} was the biggest month. The biggest week had ${hm(biggestWeek(rows).minutes / 60)}.`, art: bars(by.map(([h]) => h), by.map(([, i]) => MONTHS[i][0]), by.findIndex(([, i]) => i === w.bestMonth)) };
  } },
  { id: 'distance', name: 'Distance', scheme: 'lime', units: DISTANCE.map((x) => x[0]), when: (s) => s.w.km > 1, make: ({ w }, k) => {
    const [name, pic, size] = DISTANCE[k % DISTANCE.length], n = w.km / size; return { label: `${nf(w.km)} km is`, big: count(n), after: '', say: `${name}, in ${span(w)}.`, art: many(pic, n) };
  } },
  { id: 'energy', name: 'Energy', scheme: 'riso', units: FOOD.map((x) => x[0]), when: (s) => s.w.kcal > 500, make: ({ w }, k) => {
    const [name, pic, size] = FOOD[k % FOOD.length], n = w.kcal / size; return { label: `${nf(w.kcal)} kcal is`, big: count(n), say: `${name}, burned in ${span(w)}.`, art: many(pic, n) };
  } },
  { id: 'climb', name: 'Climb', scheme: 'blueprint', units: CLIMB.map((x) => x[0]), when: (s) => s.w.ascent > 300, make: ({ w }, k) => {
    const [name, pic, size] = CLIMB[k % CLIMB.length], n = w.ascent / size; return { label: `${nf(w.ascent)} m up is`, big: count(n), say: `${name}, stacked on top of each other.`, art: many(pic, n) };
  } },
  { id: 'clock', name: 'Time of day', scheme: 'water', when: (s) => s.w.count >= 5, make: ({ w }) => {
    const h = w.hourCount.indexOf(Math.max(...w.hourCount)); return { label: 'Most sessions start at', big: `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`, say: w.tod.blurb, art: burst(w.hourCount) };
  } },
  { id: 'weekday', name: 'Weekdays', scheme: 'moss', when: (s) => s.w.count >= 10, make: ({ w }) => ({ label: 'Your day is', big: DOW[w.bestDow], say: `${w.dowCount[w.bestDow]} sessions. ${DOW[w.quietDow]} is your quietest, with ${w.dowCount[w.quietDow]}.`, art: bars(w.dowCount, DOW.map((d) => d[0]), w.bestDow) }) },
  { id: 'mix', name: 'Sports', scheme: 'dusk', when: (s) => s.w.sports.length > 1, make: ({ w }) => ({ label: `${nf(w.count)} sessions, mostly`, big: SPORT_LABEL[w.sports[0].sport].split(' ')[0], say: `${nf((w.sports[0].hours / w.hours) * 100)}% of your time in ${span(w)}.`, art: mix(w) }) },
  { id: 'streak', name: 'Streak', scheme: 'ink', when: (s) => s.w.streak.length > 2, make: ({ w }) => ({ label: 'In a row', big: String(w.streak.length), after: 'days', say: `You kept going from ${dateLabel(w.streak.from)} to ${dateLabel(w.streak.to)}.`, art: calendar(w.calendar, w.streak.from, w.streak.to) }) },
  { id: 'heart', name: 'Heartbeats', scheme: 'crimson', when: (s) => s.w.heart.beats > 0, make: ({ w }) => ({ label: 'Heartbeats while moving', big: short(w.heart.beats), say: `You averaged ${nf(w.heart.avg)} beats a minute, and peaked at ${nf(w.heart.max)}.`, art: waves }) },
  { id: 'sleep', name: 'Sleep', scheme: 'dusk', when: (s) => s.w.sleep.nights >= 7, make: ({ w }) => ({ label: 'Asleep a night', big: hm(w.sleep.avg).replace('h ', ':').replace('m', ''), after: 'hours', say: `To bed around ${clockOf(w.sleep.bed)}, up around ${clockOf(w.sleep.wake)}. Here are your last ${w.sleep.recent.length} nights.`, art: nights(w) }) },
  { id: 'steps', name: 'Steps', scheme: 'ember', when: (s) => s.w.steps.days >= 7, make: ({ w }) => {
    const by = w.stepMonths.map((v, i) => [v, i]).filter(([v]) => v > 0), top = Math.max(...by.map(([v]) => v)); return { label: 'Total steps', big: short(w.steps.total), say: `${nf(w.steps.avg)} a day. You passed 10,000 on ${w.steps.tenK} days.`, art: bars(by.map(([v]) => v), by.map(([, i]) => MONTHS[i][0]), by.findIndex(([v]) => v === top)) };
  } },
  { id: 'ridges', name: 'Landscape', scheme: 'paper', when: (s) => s.w.hours > 10, make: ({ w }) => ({ label: `${span(w)}, month by month`, big: nf(w.activeDays), after: 'days', say: 'with a session. January is at the back, December at the front, and taller means more hours.', art: ridges(w.months) }) },
  { id: 'longest', name: 'Longest', scheme: 'aurora', when: (s) => !!s.w.longest, make: ({ w }) => { const a = w.longest!; return { label: `Longest ${NOUN[a.sport] ?? 'session'}`, big: hm(a.durationS / 3600).replace('h ', ':').replace('m', ''), after: 'hours', say: [a.distanceM > 500 && `${nf(a.distanceM / 1000, 1)} km`, a.sport === 'run' && a.distanceM > 1000 && `at ${pace(a.durationS / (a.distanceM / 1000))}`, `on ${dateLabel(a.start)}`].filter(Boolean).join(' ') + '.', art: longRun(w) }; } },
  { id: 'insight', name: 'Insight', scheme: 'moss', when: (s) => s.found.length > 0, make: ({ found }) => { const f = found[0]; return { label: 'What I learned', big: f.title, headline: true, say: f.tryThis, art: versus(f) }; } },
  { id: 'summary', name: 'Summary', scheme: 'crimson', when: (s) => s.w.count > 0, make: ({ w }) => ({ label: span(w), big: nf(w.hours), after: 'hours', say: `On ${nf(w.activeDays)} days, mostly ${SPORT_LABEL[w.sports[0].sport].toLowerCase()}.`, art: table(w) }) },
];

// ------------------------------------------------------------------ layout

let grain: HTMLCanvasElement | undefined;
function grainTile() {
  if (!grain) {
    grain = document.createElement('canvas'); grain.width = grain.height = 256; const c = grain.getContext('2d')!, d = c.createImageData(256, 256);
    let s = 7; for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; d.data[i] = d.data[i + 1] = d.data[i + 2] = s % 255; d.data[i + 3] = 255; } c.putImageData(d, 0, 0);
  }
  return grain;
}

function outline(c: CanvasRenderingContext2D, shape: Shape, b: Box) {
  const { x, y, w, h } = b; c.beginPath();
  if (shape === 'rounded') c.roundRect(x, y, w, h, 90);
  else if (shape === 'arch') { const r = Math.min(w / 2, h * 0.42); c.moveTo(x, y + h); c.lineTo(x, y + r); c.ellipse(x + w / 2, y + r, w / 2, r, 0, Math.PI, 2 * Math.PI); c.lineTo(x + w, y + h); c.closePath(); }
  else if (shape === 'dip') { const d = h * 0.11; c.moveTo(x, y); c.bezierCurveTo(x + w * 0.22, y, x + w * 0.24, y + d, x + w / 2, y + d); c.bezierCurveTo(x + w * 0.76, y + d, x + w * 0.78, y, x + w, y); c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.closePath(); }
  else c.rect(x, y, w, h);
}

/** Draws a poster to fill the canvas, whatever its pixel size. */
export function drawPoster(el: HTMLCanvasElement, poster: Poster, src: Source, look: Look, time = 0) {
  const c = el.getContext('2d')!, { scheme: s, format: f, shape } = look, W = f.w, H = f.h, k = el.width / W, p = new Pen(c, s), wide = W > H;
  c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, W, H);
  const full = shape === 'full', edge = 44, b: Box = full ? { x: 0, y: 0, w: W, h: H } : { x: edge, y: edge, w: W - edge * 2, h: H - edge - 118 };
  if (!full) { c.fillStyle = s.frame; c.fillRect(0, 0, W, H + 3); }
  c.save(); outline(c, shape, b); c.clip();
  paintBackground(c, s, b.x, b.y, b.w, b.h + (full ? 3 : 0), look.seed, time, k);
  if (look.photo) {
    const ph = look.photo, z = Math.max(b.w / ph.width, b.h / ph.height); c.save(); if (!p.dark) c.globalCompositeOperation = 'multiply';
    c.drawImage(ph, b.x + (b.w - ph.width * z) / 2, b.y + (b.h - ph.height * z) / 2, ph.width * z, ph.height * z); c.restore();
    const g = wide ? c.createLinearGradient(b.x, 0, b.x + b.w, 0) : c.createLinearGradient(0, b.y + b.h, 0, b.y); g.addColorStop(0, s.colors[0] + 'f2'); g.addColorStop(0.45, s.colors[0] + '99'); g.addColorStop(1, s.colors[0] + '40'); c.fillStyle = g; c.fillRect(b.x, b.y, b.w, b.h);
  }

  const text = poster.make(src, look.unit), M = full ? 84 : 64, foot = full ? 150 : 70;
  const top = b.y + (shape === 'arch' ? (wide ? 90 : 190) : shape === 'dip' ? b.h * 0.11 + 60 : 110), inner: Box = { x: b.x + M, y: top, w: b.w - M * 2, h: b.y + b.h - foot - top };
  const col = wide ? inner.w * 0.44 : inner.w;
  let y = inner.y + inner.h;
  if (look.words) { p.font(44, "text", 600); const ls = p.lines(text.say, col); y -= (ls.length - 1) * 54; ls.forEach((t, i) => p.text(t, inner.x, y + i * 54)); y -= 70; }
  if (text.headline) { const size = H < 1200 ? 92 : 124; p.font(size, 'tall'); const ls = p.lines(text.big, col); y -= (ls.length - 1) * size * 0.98; ls.forEach((t, i) => p.text(t, inner.x, y + i * size * 0.98)); y -= size * 0.74; }
  else {
    const low = /[gjpqy,]/.test(text.big + (text.after ?? '')); const after = text.after ? ` ${text.after}` : '', max = wide ? 430 : H > 1500 ? 470 : H > 1200 ? 330 : 250; let size = max; p.font(size, 'tall');
    while (p.c.measureText(text.big + after).width > col) p.font((size -= 4), 'tall');
    if (low) y -= size * 0.17;
    p.text(text.big, inner.x - size * 0.02, y); const bw = p.c.measureText(text.big).width; if (after) p.text(after, inner.x + bw, y, 'left', s.ink, 0.62); y -= size * 0.735;
  }
  let cap = 32; const label = text.label; p.font(cap, 'wide', 700); while (cap > 18 && p.c.measureText(label.toUpperCase()).width + label.length * cap * 0.09 > col) p.font(--cap, 'wide', 700);
  y -= 34; p.caps(label, inner.x, y, cap); y -= cap + (H > 1500 ? 70 : 44);
  text.art?.(p, wide ? { x: inner.x + inner.w * 0.5, y: inner.y, w: inner.w * 0.5, h: inner.h } : { x: inner.x, y: inner.y, w: inner.w, h: y - inner.y });
  c.restore();

  const fy = H - (full ? 62 : 46), fx = full ? M : edge + 8;
  p.font(34, 'wide', 800); p.text('splits', fx, fy); p.font(26, 'text', 500); p.text(src.w.sample ? 'sample data' : span(src.w), W - fx, fy, 'right', s.ink, 0.75);
  c.save(); c.globalCompositeOperation = 'overlay'; c.globalAlpha = 0.13; const pat = c.createPattern(grainTile(), 'repeat')!; pat.setTransform(new DOMMatrix().scale(1.4)); c.fillStyle = pat; c.fillRect(0, 0, W, H + 3); c.restore();
}
