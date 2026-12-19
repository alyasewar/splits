// The pictures. Each subject says what it has to say once; four layouts then
// arrange it for any of the four sizes, on a canvas.

import { trimEnds } from '../lib/gpx';
import { usualBefore } from '../lib/day';
import { daySentence, dur } from '../lib/say';
import type { Finding } from '../lib/insight';
import type { Route } from '../lib/types';
import { clockOf, dateLabel, DOW, hm, MONTHS, pace, SPORT_LABEL, type Wrap } from '../lib/wrap';
import { biggestWeek, type DayRow } from '../lib/year';
import * as art from './art';
import type { Art, Ring } from './art';
import { faceById, Pen, veilFor, type Box, type Face } from './pen';
import { paintBackground, type Scheme } from './shader';

export { fontsReady, FACES, type Face } from './pen';
export type Shape = 'full' | 'rounded' | 'arch' | 'dip' | 'circle';
export type Format = { id: string; name: string; w: number; h: number };
export const FORMATS: Format[] = [
  { id: 'story', name: 'Story', w: 1080, h: 1920 }, { id: 'portrait', name: 'Portrait', w: 1080, h: 1350 },
  { id: 'square', name: 'Square', w: 1080, h: 1080 }, { id: 'wide', name: 'Wide', w: 1920, h: 1080 },
];
export const SHAPES: Array<{ id: Shape; name: string }> = [
  { id: 'full', name: 'Full' }, { id: 'rounded', name: 'Rounded' }, { id: 'arch', name: 'Arch' }, { id: 'dip', name: 'Dip' }, { id: 'circle', name: 'Circle' },
];
export type LayoutId = 'dial' | 'poster' | 'tiles' | 'journal';
export const LAYOUTS: Array<{ id: LayoutId; name: string; face: string }> = [{ id: 'dial', name: 'Dial', face: 'uncut' }, { id: 'poster', name: 'Poster', face: 'basteleur' }, { id: 'tiles', name: 'Tiles', face: 'allo' }, { id: 'journal', name: 'Journal', face: 'feroniapi' }];

export type Look = {
  scheme: Scheme; format: Format; shape: Shape; seed: number; words: boolean; unit: number;
  layout?: LayoutId; face?: Face; name?: string; hideEnds?: boolean;
  /** Leaves the background out, for a sticker, or everything else out, for a wallpaper. */
  only?: 'sticker' | 'background';
  photo?: CanvasImageSource & { width: number; height: number };
};
export type Source = { w: Wrap; rows: DayRow[]; all: DayRow[]; index: number; found: Finding[]; routes: Route[] };
/** `story` marks its numbers with *stars*. */
type Content = { label: string; big: string; after?: string; say: string; story: string; stats: Array<[string, string]>; art: Art; ring: Ring; open?: boolean };
export type Poster = { id: string; name: string; scheme: string; layout: LayoutId; units?: string[]; unitLabel?: string; when: (s: Source) => boolean; make: (s: Source, unit: number, hideEnds?: boolean) => Content };

const { nf } = art;
const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e5 ? `${Math.round(n / 1000)}K` : nf(n));
const clockHm = (h: number) => hm(h).replace('h ', ':').replace('m', '');
const NOUN: Record<string, string> = { run: 'run', ride: 'ride', walk: 'walk', hike: 'hike', swim: 'swim', strength: 'strength session', yoga: 'yoga session' };
const span = (w: Wrap) => (w.period.key === 'last12' ? 'the last 12 months' : w.period.label);
const few = (xs: Array<[string, string] | false | undefined | 0>) => xs.filter((x): x is [string, string] => !!x).slice(0, 4);
const count = (n: number) => (n < 20 ? nf(n, 1) : nf(n));

const FROM = ['Dubai', 'London', 'New York', 'Singapore', 'Sydney', 'São Paulo'];
// kWh for one of each. A litre kettle from cold is about 0.1, an electric car about 0.16 a kilometre, a phone about 0.015.
const POWER = [['a light bulb', 0.01], ['an electric car', 0.16], ['kettles', 0.1], ['phones', 0.015]] as const;
const CLIMB = [['Everest', 8849], ['Burj Khalifa', 828], ['Mont Blanc', 4806]] as const;

const basics = (w: Wrap) => few([['Sessions', nf(w.count)], w.km > 1 && ['Distance', `${nf(w.km)} km`], w.ascent > 100 && ['Climbed', `${nf(w.ascent)} m`], w.sleep.nights > 6 && ['Sleep', hm(w.sleep.avg)], w.steps.days > 6 && ['Steps a day', nf(w.steps.avg)], ['Best streak', `${w.streak.length} days`]]);
const sportsWord = (w: Wrap) => SPORT_LABEL[w.sports[0].sport].toLowerCase();

export const POSTERS: Poster[] = [
  { id: 'around', name: 'All round', scheme: 'ember', layout: 'dial', when: (s) => s.w.count > 0, make: ({ w, rows }) => ({
    label: `${span(w)}, all round`, big: w.hours < 10 ? clockHm(w.hours) : nf(w.hours), after: 'hours', stats: basics(w),
    say: 'One turn is the whole period. From the outside in: time moving, sleep, steps and resting heart rate.',
    story: `In ${span(w)} you moved for *${nf(w.hours)} hours* on *${nf(w.activeDays)} days*, mostly ${sportsWord(w)}.${w.sleep.nights > 6 ? ` You slept *${hm(w.sleep.avg)}* a night.` : ''}`,
    art: art.alone(art.around(rows, w), 0.2), ring: art.around(rows, w) }) },
  { id: 'day', name: 'This day', scheme: 'water', layout: 'dial', when: (s) => s.all.length > 0, make: ({ all, index }) => {
    const d = all[index], t = new Date(d.t), u = usualBefore(all, index), ring = art.dayDial(d, u);
    return { label: `${DOW[(t.getUTCDay() + 6) % 7]}, ${dateLabel(d.date)}`, big: d.minutes >= 60 ? clockHm(d.minutes / 60) : d.minutes ? nf(d.minutes) : 'Rest', after: d.minutes >= 60 ? 'hours' : d.minutes ? 'minutes' : '', say: daySentence(d, u), story: daySentence(d, u).replace(/\d+h \d+m|\d[\d.,]* (?:km|minutes|min)\b/g, '*$&*'),
      stats: few([d.steps && ['Steps', nf(d.steps)], d.sleepH && ['Sleep', hm(d.sleepH)], d.rhr && ['Resting heart', `${d.rhr} bpm`], d.battery && ['Body Battery', String(d.battery)]]), art: art.alone(ring, 0.2), ring };
  } },
  { id: 'hours', name: 'Hours', scheme: 'ember', layout: 'poster', when: (s) => s.w.count > 0, make: ({ w, rows }) => {
    const top = hm(biggestWeek(rows).minutes / 60), ring = art.trunk(w.weekly);
    return { label: `Time moving, ${span(w)}`, big: w.hours < 10 ? clockHm(w.hours) : nf(w.hours), after: 'hours', say: `A ring for every week, like a tree. The biggest, lit, had ${top}.`, story: `You grew a ring for every week of ${span(w)}. The thickest one is *${top}* and they add up to *${nf(w.hours)} hours*.`,
      stats: few([['Biggest week', top], ['Biggest month', MONTHS[w.bestMonth]], ['Days active', nf(w.activeDays)], ['A week', `${nf(w.minutesPerWeek / 60, 1)} h`]]), art: art.alone(ring, 0.04), ring };
  } },
  { id: 'route', name: 'Route', scheme: 'aurora', layout: 'poster', when: (s) => s.routes.length > 0, make: ({ routes, w }, _, hideEnds = true) => {
    const r = routes[0], km = r.distanceM / 1000, time = r.durationS, shown = hideEnds ? trimEnds(r.points, 300) : r.points, when = r.start ? dateLabel(r.start) : '';
    return { label: r.name || `Longest ${NOUN[r.sport] ?? 'route'}`, big: nf(km, 1), after: 'km', say: [when, time && dur(time), r.ascentM > 20 && `${nf(r.ascentM)} m up`].filter(Boolean).join(', ') + '.', story: `On *${when || span(w)}* you went *${nf(km, 1)} km*${r.ascentM > 20 ? `, climbed *${nf(r.ascentM)} m*` : ''}${time ? ` and were out for *${dur(time)}*` : ''}.`,
      stats: few([time && ['Time', clockHm(time / 3600)], r.ascentM > 20 && ['Climbed', `${nf(r.ascentM)} m`], time && r.sport === 'run' && ['Pace', pace(time / km)], time && r.sport !== 'run' && ['Speed', `${nf(km / (time / 3600), 1)} km/h`], r.highM !== undefined && ['Highest', `${nf(r.highM)} m`]]),
      art: art.trail(shown, r.distanceM), ring: art.trailRing(shown, r.distanceM), open: true };
  } },
  { id: 'routes', name: 'Every route', scheme: 'moss', layout: 'poster', when: (s) => s.routes.length > 3, make: ({ routes, w }) => {
    const km = routes.reduce((s, r) => s + r.distanceM, 0) / 1000, up = routes.reduce((s, r) => s + r.ascentM, 0);
    return { label: `Where you went, ${span(w)}`, big: String(routes.length), after: 'routes', say: `${nf(km)} km between them.${routes.length > 30 ? ' These are the thirty longest.' : ''} The longest is lit.`, story: `*${routes.length} routes*, *${nf(km)} km* and *${nf(up)} m* of climbing. This is the shape of each one.`, stats: few([['Together', `${nf(km)} km`], ['Climbed', `${nf(up)} m`], ['Longest', `${nf(routes[0].distanceM / 1000, 1)} km`]]), art: art.atlas(routes), ring: (p, x, y, r) => art.atlas(routes.slice(0, 16))(p, { x: x - r * 0.68, y: y - r * 0.68, w: r * 1.36, h: r * 1.36 }), open: true };
  } },
  { id: 'distance', name: 'Distance', scheme: 'lime', layout: 'poster', unitLabel: 'Set off from', units: FROM, when: (s) => s.w.km > 1, make: ({ w }, k) => {
    const from = FROM[k % FROM.length], { to, d, part } = art.reach(from, w.km), ring = art.globe(from, w.km), spare = w.km - d;
    return { label: `${nf(w.km)} km is`, big: part < 1 ? `${Math.floor(part * 100)}%` : `${from} to ${to}`, say: part < 1 ? `of the way from ${from} to ${to}.` : `in a straight line${spare > 20 ? `, with ${nf(spare)} km to spare` : ''}.`, story: part < 1 ? `You covered *${nf(w.km)} km*, *${Math.floor(part * 100)}%* of the way from ${from} to ${to}.` : `You covered *${nf(w.km)} km*. Set off from ${from} and you'd be past *${to}* by now.`,
      stats: few([['Distance', `${nf(w.km)} km`], w.farthest && ['Farthest', `${nf(w.farthest.distanceM / 1000, 1)} km`], ['Marathons', nf(w.km / 42.195, 1)], ['Round the Earth', `${nf((w.km / 40075) * 100, 1)}%`]]), art: art.alone(ring), ring, open: true };
  } },
  { id: 'energy', name: 'Energy', scheme: 'dusk', layout: 'poster', unitLabel: 'Enough for', units: POWER.map((x) => x[0]), when: (s) => s.w.kcal > 500, make: ({ w, rows }, k) => {
    const [name, each] = POWER[k % POWER.length], kwh = w.kcal * 0.001163, n = kwh / each, ring = art.sun(rows), years = n / 8766;
    const [big, after, rest] = name === 'a light bulb' ? (years >= 1 ? [nf(years, 1), 'years', 'of light from one LED bulb'] : [nf(n / 24), 'days', 'of light from one LED bulb']) : name === 'an electric car' ? [nf(n), 'km', 'in an electric car'] : name === 'kettles' ? [nf(n), 'kettles', 'brought to the boil'] : [nf(n), 'phones', 'charged from flat'];
    return { label: `${nf(w.kcal)} kcal is`, big, after, say: `${rest}. Each ray is a day, as long as the energy you used.`, story: `You burned *${nf(w.kcal)} kcal*. That's *${big} ${after}* ${rest}.`, stats: few([['Burned', `${short(w.kcal)} kcal`], ['As power', `${nf(kwh)} kWh`], ['A session', `${nf(w.kcal / w.count)} kcal`]]), art: art.alone(ring, 0.05), ring };
  } },
  { id: 'climb', name: 'Climb', scheme: 'blueprint', layout: 'poster', unitLabel: 'Measure it in', units: CLIMB.map((x) => x[0]), when: (s) => s.w.ascent > 300, make: ({ w, rows }, k) => {
    const [name, size] = CLIMB[k % CLIMB.length], n = w.ascent / size, times = n < 1 ? `${nf(n * 100)}% of the way up ${name}` : `${name}, ${count(n)} times over`;
    return { label: `Climbed, ${span(w)}`, big: nf(w.ascent), after: 'm', say: `${times}. The mountain is your climbing added up, day after day.`, story: `You climbed *${nf(w.ascent)} m*. That's ${times.replace(/\d[\d.,]*%?/, '*$&*')}.`, stats: few([[name, n < 1 ? `${nf(n * 100)}%` : `× ${count(n)}`], ['A week', `${nf(w.ascent / Math.max(1, w.weeks))} m`], ['Floors', nf(w.ascent / 3)]]), art: art.mountain(rows), ring: art.shell(rows) };
  } },
  { id: 'clock', name: 'Time of day', scheme: 'water', layout: 'dial', when: (s) => s.w.count >= 5, make: ({ w }) => {
    const h = w.hourCount.indexOf(Math.max(...w.hourCount)), ring = art.burst(w.hourCount);
    return { label: 'Most sessions start at', big: `${h % 12 || 12}`, after: h < 12 ? 'am' : 'pm', say: w.tod.blurb, story: `You're at your best around *${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}*. ${w.tod.blurb}`, stats: few([['Kind', w.tod.label], ['In that window', `${Math.round(w.tod.share * 100)}%`], ['Sessions', nf(w.count)]]), art: art.alone(ring), ring };
  } },
  { id: 'weekday', name: 'Weekdays', scheme: 'moss', layout: 'poster', when: (s) => s.w.count >= 10, make: ({ w }) => { const ring = art.petals(w.dowCount, art.weekdayNames, w.bestDow); return { label: 'Your day is', big: DOW[w.bestDow], say: `${w.dowCount[w.bestDow]} sessions. ${DOW[w.quietDow]} is your quietest, with ${w.dowCount[w.quietDow]}.`, story: `*${DOW[w.bestDow]}* is your day, with *${w.dowCount[w.bestDow]}* sessions. *${DOW[w.quietDow]}* is the quiet one.`, stats: few([['Busiest', `${w.dowCount[w.bestDow]}`], ['Quietest', `${w.dowCount[w.quietDow]}`], ['Sessions', nf(w.count)]]), art: art.alone(ring, 0.02), ring }; } },
  { id: 'mix', name: 'Sports', scheme: 'dusk', layout: 'poster', when: (s) => s.w.sports.length > 1, make: ({ w }) => { const p = nf((w.sports[0].hours / w.hours) * 100); return { label: `${nf(w.count)} sessions, mostly`, big: SPORT_LABEL[w.sports[0].sport].split(' ')[0], say: `${p}% of your time in ${span(w)}.`, story: `*${p}%* of your time went on *${sportsWord(w)}*.${w.sports[1] ? ` ${SPORT_LABEL[w.sports[1].sport]} came next, with *${nf(w.sports[1].hours)} hours*.` : ''}`, stats: few(w.sports.slice(0, 4).map((s) => [SPORT_LABEL[s.sport].split(' ')[0], `${nf(s.hours)} h`])), art: art.spheres(w), ring: art.shares(w) }; } },
  { id: 'streak', name: 'Streak', scheme: 'ink', layout: 'poster', when: (s) => s.w.streak.length > 2, make: ({ w, rows }) => ({ label: 'In a row', big: String(w.streak.length), after: 'days', say: `You kept going from ${dateLabel(w.streak.from)} to ${dateLabel(w.streak.to)}.`, story: `From *${dateLabel(w.streak.from)}* to *${dateLabel(w.streak.to)}* you didn't miss a day. *${w.streak.length}* in a row.`, stats: few([['From', dateLabel(w.streak.from)], ['To', dateLabel(w.streak.to)], ['Days active', nf(w.activeDays)]]), art: art.calendar(w), ring: art.spiral(rows, (d) => Math.min(1, d.minutes / 110), (d) => d.date >= w.streak.from && d.date <= w.streak.to) }) },
  { id: 'heart', name: 'Heartbeats', scheme: 'crimson', layout: 'poster', when: (s) => s.w.heart.beats > 0, make: ({ w }) => ({ label: 'Heartbeats while moving', big: short(w.heart.beats), say: `You averaged ${nf(w.heart.avg)} beats a minute, and peaked at ${nf(w.heart.max)}.`, story: `Your heart beat *${short(w.heart.beats)}* times while you were moving. It averaged *${nf(w.heart.avg)}* and once reached *${nf(w.heart.max)}*.`, stats: few([['Average', `${nf(w.heart.avg)} bpm`], ['Peak', `${nf(w.heart.max)} bpm`], w.heart.rhrDays > 6 && ['Resting', `${nf(w.heart.rhrLast)} bpm`]]), art: art.threads, ring: art.pulse }) },
  { id: 'sleep', name: 'Sleep', scheme: 'dusk', layout: 'dial', when: (s) => s.w.sleep.nights >= 7, make: ({ w }) => { const ring = art.nights(w); return { label: 'Asleep a night', big: clockHm(w.sleep.avg), after: 'hours', say: `Your latest nights, the last one lit. To bed around ${clockOf(w.sleep.bed)}, up around ${clockOf(w.sleep.wake)}.`, story: `You slept *${hm(w.sleep.avg)}* a night, from about *${clockOf(w.sleep.bed)}* to *${clockOf(w.sleep.wake)}*.`, stats: few([['Bed', clockOf(w.sleep.bed)], ['Up', clockOf(w.sleep.wake)], ['7 h or more', `${nf(w.sleep.sevenPlus)} nights`]]), art: art.alone(ring), ring }; } },
  { id: 'steps', name: 'Steps', scheme: 'aurora', layout: 'poster', when: (s) => s.w.steps.days >= 7, make: ({ w, rows }) => { const ring = art.spiral(rows, (d) => Math.min(1, (d.steps ?? 0) / 22000), (d) => (d.steps ?? 0) >= 10000); return { label: 'Total steps', big: short(w.steps.total), say: `A dot a day, from the middle out. The ${w.steps.tenK} lit ones passed 10,000.`, story: `*${short(w.steps.total)}* steps, about *${nf(w.steps.avg)}* a day. You passed 10,000 on *${w.steps.tenK}* of them.`, stats: few([['A day', nf(w.steps.avg)], ['Over 10,000', `${w.steps.tenK} days`], w.steps.best && ['Best day', nf(w.steps.best.steps ?? 0)]]), art: art.alone(ring, 0.03), ring }; } },
  { id: 'ridges', name: 'Landscape', scheme: 'paper', layout: 'poster', when: (s) => s.w.hours > 10, make: ({ w }) => ({ label: `${span(w)}, month by month`, big: nf(w.activeDays), after: 'days', say: `January is at the back, December at the front. Taller means more hours, and ${MONTHS[w.bestMonth]} is lit.`, story: `You were out on *${nf(w.activeDays)} days*. *${MONTHS[w.bestMonth]}* was the high point, with *${nf(w.months[w.bestMonth])} hours*.`, stats: few([['Peak', MONTHS[w.bestMonth]], ['In it', `${nf(w.months[w.bestMonth])} h`], ['Days active', nf(w.activeDays)]]), art: art.ridges(w.months), ring: art.petals(w.months, MONTHS.map((m) => m[0]), w.bestMonth) }) },
  { id: 'longest', name: 'Longest', scheme: 'crimson', layout: 'dial', when: (s) => !!s.w.longest, make: ({ w }) => { const a = w.longest!, ring = art.watchArc(a), km = a.distanceM / 1000; return { label: `Longest ${NOUN[a.sport] ?? 'session'}`, big: clockHm(a.durationS / 3600), after: 'hours', say: `From ${clockOf((a.start % 86400000) / 60000)} to ${clockOf((a.start % 86400000) / 60000 + a.durationS / 60)} on ${dateLabel(a.start)}.${km > 0.5 ? ` You covered ${nf(km, 1)} km.` : ''}`, story: `On *${dateLabel(a.start)}* you kept going for *${hm(a.durationS / 3600)}*${km > 0.5 ? ` and covered *${nf(km, 1)} km*` : ''}.`, stats: few([km > 0.5 && ['Distance', `${nf(km, 1)} km`], a.avgHr && ['Heart', `${a.avgHr} bpm`], a.ascentM && a.ascentM > 20 && ['Climbed', `${nf(a.ascentM)} m`], a.kcal && ['Burned', `${nf(a.kcal)} kcal`]]), art: art.alone(ring, 0.2), ring }; } },
  { id: 'insight', name: 'Insight', scheme: 'water', layout: 'journal', when: (s) => s.found.length > 0, make: ({ found }) => { const f = found[0]; return { label: 'What I learned', big: f.title, say: f.tryThis, story: f.title.replace(/(\d[\d½:.]*(?: (?:points|minutes|bpm|hours))?)/g, '*$1*') + '.', stats: few([[f.a.label, f.a.show], [f.b.label, f.b.show]]), art: art.ladders(f), ring: art.versusRing(f) }; } },
  { id: 'summary', name: 'Summary', scheme: 'crimson', layout: 'tiles', when: (s) => s.w.count > 0, make: ({ w, rows }) => ({ label: span(w), big: w.hours < 10 ? clockHm(w.hours) : nf(w.hours), after: 'hours', say: `On ${nf(w.activeDays)} days, mostly ${sportsWord(w)}.`, story: `*${nf(w.hours)} hours*, *${nf(w.count)} sessions*, *${nf(w.km)} km*. Mostly ${sportsWord(w)}.`, stats: basics(w), art: art.alone(art.around(rows, w), 0.3), ring: art.around(rows, w) }) },
];

// ------------------------------------------------------------------ layouts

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
  else if (shape === 'circle') { c.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2); c.closePath(); }
  else c.rect(x, y, w, h);
}

const veils = new Map<string, number>();
type Ctx = { p: Pen; t: Content; look: Look; b: Box; wide: boolean; circle: boolean; key: string };

/** Lays just enough of the ground colour under a box for the words on it to read at 4.5 to 1. */
function veil(k: Ctx, b: Box, feather: number, want = 4.6, tag = '', ink = k.p.s.ink) {
  const { p } = k, id = `${k.key}${tag}${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.w)},${Math.round(b.h)}`;
  if (k.look.only === 'sticker') return;
  let a = veils.get(id); if (a === undefined) { a = veilFor(p.c, b, ink, p.s.colors[0], want); if (p.dark && a > 0) a = Math.min(0.96, a + 0.05); if (veils.size > 900) veils.clear(); veils.set(id, a); }
  if (a <= 0) return;
  const hex = Math.round(a * 255).toString(16).padStart(2, '0'), c = p.c, y0 = b.y - feather, y1 = b.y + b.h + feather, g = c.createLinearGradient(0, y0, 0, y1), f = feather / (y1 - y0), col = p.s.colors[0];
  g.addColorStop(0, col + '00'); g.addColorStop(f, col + hex); g.addColorStop(1 - f, col + hex); g.addColorStop(1, col + '00'); c.fillStyle = g;
  if (k.wide && tag !== 'f') { c.save(); c.globalAlpha = a; c.fillStyle = p.ramp(b.x + b.w * 0.85, 0, b.x + b.w * 1.25, 0, col, col + '00'); c.fillRect(k.b.x, k.b.y, b.x + b.w * 1.25 - k.b.x, k.b.h); c.restore(); } else c.fillRect(k.b.x, y0, k.b.w, y1 - y0);
}

/** A number with its unit beside it, sitting on a baseline. Returns its height. */
function number(k: Ctx, x: number, base: number, w: number, h: number, align: 'left' | 'center' = 'left', draw = true) {
  const { p, t } = k; let f = p.fit(t.big, w, h), gap = 0, uw = 0, us = 0;
  if (t.after) { for (let i = 0; i < 6; i++) { us = Math.max(34, f.size * 0.4); p.big(us); uw = p.width(t.after); gap = f.size * 0.1; if (f.w + gap + uw <= w) break; f = p.fit(t.big, (w - gap - uw) * 0.99, h); } }
  if (draw) { const all = f.w + (t.after ? gap + uw : 0), at = align === 'center' ? x - all / 2 : x - f.size * 0.02; p.big(f.size); p.text(t.big, at, base); if (t.after) { p.big(us); p.text(t.after, at + f.w + gap, base, 'left', p.s.accent); } }
  return { up: f.up, down: Math.max(f.down, t.after && /[gjpqy]/.test(t.after) ? us * 0.22 : 0) };
}

/** The headline, however long: a number, a word, or a sentence over several lines. */
function headline(k: Ctx, x: number, bottom: number, w: number, h: number, draw = true) {
  const { p, t } = k; if (t.big.length < 12 || !t.big.includes(' ')) { const f = number(k, x, 0, w, h, 'left', false), base = bottom - f.down; if (draw) number(k, x, base, w, h); return f.up + f.down; }
  let size = h * 0.8, ls: string[] = []; for (; size > 44; size -= 4) { p.big(size); ls = p.lines(t.big, w); if (ls.length * size * 1.02 <= Math.max(h, size * 2.1) && ls.every((l) => p.width(l) <= w)) break; }
  if (draw) ls.forEach((l, i) => p.text(l, x, bottom - size * 0.2 - (ls.length - 1 - i) * size * 1.02)); return ls.length * size * 1.02;
}

function label(k: Ctx, t: string, x: number, y: number, w: number, align: CanvasTextAlign = 'left', size = 40, color = k.p.s.ink) { const { p } = k; p.font(size, 700); while (size > 22 && p.width(t) > w) p.font(--size, 700); p.text(t[0].toUpperCase() + t.slice(1), x, y, align, color); }

function statRow(k: Ctx, b: Box, n = 3) {
  const { p } = k, list = k.t.stats.slice(0, n), w = b.w / list.length;
  list.forEach(([name, v], i) => { const x = b.x + i * w; if (i) p.line(x, b.y + 4, x, b.y + b.h - 4, 2.5, p.s.ink, 0.45); const left = x + (i ? 26 : 0), room = w - (i ? 40 : 20); const f = p.fit(v, room, 58); p.text(v, left, b.y + f.up + 4); p.font(34, 600); let s = 34; while (p.width(name) > room && s > 20) p.font(--s, 600); p.text(name, left, b.y + b.h - 4); });
}

function dial(k: Ctx, area: Box) {
  const { p, t, look, wide, circle } = k, small = !wide && area.h < 900, word = !t.open && t.big.length < 12, bottom = area.y + area.h;
  p.font(46, 550); const n = look.words ? Math.min(word ? 4 : 2, p.lines(t.say, area.w).length) : 0, under = 118 + 62 + (n ? n * 57 + 17 : 0) + 56 + (word ? 0 : headline(k, 0, 0, area.w, area.h > 1200 ? 170 : 110, false) + 14);
  const r = wide ? Math.min(area.h / 2, area.w * 0.27) : circle ? area.h * 0.34 : small ? area.h * 0.37 : Math.min(area.w / 2 + 34, (area.h - under - (area.h > 1200 ? 126 : 60)) / 2), x = wide ? area.x + area.w - r : area.x + area.w / 2, cy = wide ? area.y + area.h / 2 : area.y + r + (circle ? 46 : small ? 50 : area.h > 1200 ? 96 : 30), hole = r * 0.47;
  if (look.only !== 'sticker') p.disc(x, cy, r * 1.12, p.glowRamp(x, cy, r * 0.2, r * 1.12, p.s.colors[0] + (p.dark ? 'd9' : 'c0'), p.s.colors[0] + (p.dark ? 'b8' : '99'), p.s.colors[0] + '00'));
  t.ring(p, x, cy, r, hole);
  if (word) {
    if (look.only !== 'sticker') p.disc(x, cy, hole * 0.98, p.s.colors[0], p.dark ? 0.55 : 0.5);
    const f = p.fit(t.big, hole * 1.62, hole * 0.62); p.text(t.big, x, cy + f.up / 2 - (t.after ? hole * 0.1 : 0), 'center'); if (t.after) { p.big(Math.max(34, hole * 0.24)); p.text(t.after, x, cy + f.up / 2 + hole * 0.28, 'center', p.s.accent); }
  }
  if (small) {
    if (circle) {
      veil(k, { x: area.x, y: area.y - 6, w: area.w, h: 46 }, 28);
      label(k, t.label, area.x + area.w / 2, area.y + 24, area.w * 0.85, 'center', 34);
      veil(k, { x: area.x, y: bottom - 110, w: area.w, h: 110 }, 34);
      if (word) statRow(k, { x: area.x, y: bottom - 102, w: area.w, h: 102 }); else headline(k, area.x, bottom, area.w, 96);
      return;
    }
    const at: Box = { x: area.x, y: area.y - 40, w: area.w * 0.36, h: 60 }; veil(k, at, 40); p.font(40, 700); p.lines(t.label[0].toUpperCase() + t.label.slice(1), area.w * 0.3).forEach((l, i) => p.text(l, area.x, area.y + i * 46));
    veil(k, { x: area.x, y: bottom - 124, w: area.w, h: 124 }, 40);
    if (word) statRow(k, { x: area.x, y: bottom - 112, w: area.w, h: 112 }); else headline(k, area.x, bottom, area.w, 104); return;
  }
  const side: Box = wide ? { x: area.x, y: area.y, w: area.w - r * 2 - 80, h: area.h } : area, say = look.words ? (p.font(46, 550), p.lines(t.say, side.w).slice(0, wide || word ? 4 : 2)) : [];
  if (wide) veil(k, { ...side, y: area.y + area.h * 0.3, h: area.h * 0.7 }, 60); else veil(k, { x: area.x, y: cy + r + 30, w: area.w, h: bottom - cy - r - 30 }, 70);
  let y = bottom; if (t.stats.length) { statRow(k, { x: side.x, y: y - 118, w: side.w, h: 118 }, wide ? 2 : 3); y -= 118 + 62; }
  if (word && !wide) y = Math.min(y, cy + r + (area.h > 1200 ? 130 : 84) + 74 + (say.length - 1) * 57); // sit close under the dial
  if (say.length) { p.font(46, 550); say.forEach((l, i) => p.text(l, side.x, y - (say.length - 1 - i) * 57)); y -= (say.length - 1) * 57 + 74; }
  if (!word) y -= headline(k, side.x, y + 10, side.w, wide ? 190 : area.h > 1200 ? 170 : 110) + 24;
  label(k, t.label, side.x, y, side.w, 'left', word ? 56 : 44);
}

function poster(k: Ctx, area: Box) {
  const { p, t, look, wide, circle } = k, w = wide ? area.w * 0.45 : area.w, tall = area.h > 1200, size = circle ? 32 : tall || wide ? 48 : 42, lead = size * 1.22; let y = area.y + area.h; p.font(size, 550);
  const ls = look.words ? p.lines(t.say, w).slice(0, circle ? 2 : 99) : [], h = wide ? 330 : tall ? 380 : circle ? 132 : area.h > 900 ? 230 : 170, foot = (ls.length ? (ls.length - 1) * lead + size + 28 : 0) + headline(k, area.x, 0, w, h, false) + 26 + (circle ? 36 : 44);
  t.art(p, wide ? { x: area.x + area.w * 0.5, y: area.y, w: area.w * 0.5, h: area.h } : { x: area.x, y: area.y, w: area.w, h: area.h - foot - (tall ? 56 : 22) });
  veil(k, { x: area.x, y: y - foot, w, h: foot }, wide ? 60 : 42);
  if (ls.length) { p.font(size, 550); y -= (ls.length - 1) * lead; ls.forEach((l, i) => p.text(l, area.x, y + i * lead)); y -= size + 28; }
  y -= headline(k, area.x, y, w, h) + 26; label(k, t.label, area.x, y, w, 'left', circle ? 34 : 46);
}

function tiles(k: Ctx, area: Box) {
  const { p, t, look, wide, circle } = k, g = circle ? 14 : 20, r = circle ? 24 : 34, solid = look.only === 'sticker' ? 0.92 : p.dark ? 0.8 : 0.84, fill = p.s.colors[0], put = (b: Box, a = solid) => { p.tile(b, r, fill, a); p.c.save(); p.c.strokeStyle = p.s.ink; p.c.globalAlpha *= 0.22; p.c.lineWidth = 2.5; p.c.beginPath(); p.c.roundRect(b.x, b.y, b.w, b.h, r); p.c.stroke(); p.c.restore(); };
  const stats = t.stats.slice(0, 4), rowsN = Math.ceil(stats.length / 2), small = !wide && area.h < 900, statH = wide ? (area.h - g * (rowsN - 1) - (look.words ? 190 + g : 0)) / rowsN : circle ? 112 : small ? 136 : area.h < 1200 ? 160 : 214, say = look.words && !small ? (wide ? 190 : 170) : 0;
  const hero: Box = wide ? { x: area.x, y: area.y, w: area.w * 0.55, h: area.h } : { x: area.x, y: area.y, w: area.w, h: area.h - rowsN * (statH + g) - (say ? say + g : 0) }; put(hero);
  const pad = circle ? 24 : 40, headH = Math.min(hero.h * 0.25, circle ? 120 : 190);
  label(k, t.label, hero.x + pad, hero.y + pad + (circle ? 26 : 34), hero.w - pad * 2, 'left', circle ? 30 : 40);
  const used = headline(k, hero.x + pad, hero.y + hero.h - pad, hero.w - pad * 2, headH);
  p.c.save(); p.c.beginPath(); p.c.roundRect(hero.x, hero.y, hero.w, hero.h, r); p.c.clip(); t.art(p, { x: hero.x + pad, y: hero.y + pad + (circle ? 48 : 66), w: hero.w - pad * 2, h: hero.h - used - pad * 2 - (circle ? 68 : 100) }); p.c.restore();
  const sx = wide ? hero.x + hero.w + g : area.x, sw = wide ? area.w - hero.w - g : area.w; let y = wide ? area.y : hero.y + hero.h + g;
  stats.forEach(([name, v], i) => { const last = stats.length % 2 && i === stats.length - 1, b: Box = { x: sx + (i % 2) * ((sw + g) / 2), y: y + Math.floor(i / 2) * (statH + g), w: last ? sw : (sw - g) / 2, h: statH }, hot = i === 0; if (hot) p.tile(b, r, p.s.accent); else put(b); const ink = hot ? (p.dark ? p.s.colors[0] : '#ffffff') : p.s.ink; p.fit(v, b.w - (circle ? 42 : 64), Math.min(circle ? 56 : 78, statH - (circle ? 62 : small ? 80 : 110))); p.text(v, b.x + (circle ? 20 : 32), b.y + b.h - (circle ? 18 : small ? 24 : 34), 'left', ink); p.font(circle ? 24 : small ? 30 : 34, 650); p.text(name, b.x + (circle ? 20 : 32), b.y + (circle ? 34 : small ? 42 : 58), 'left', ink); });
  if (say) { const b: Box = { x: sx, y: area.y + area.h - say, w: sw, h: say }; put(b); let s = 40, ls: string[]; do { p.font(s, 550); ls = p.lines(t.say, b.w - 72); } while (ls.length * s * 1.25 > say - 44 && --s > 26); ls.forEach((l, i) => p.text(l, b.x + 36, b.y + say / 2 + s * 0.34 + (i - (ls.length - 1) / 2) * s * 1.25)); }
}

function journal(k: Ctx, area: Box) {
  const { p, t, wide } = k, w = wide ? area.w * 0.52 : area.w, words = t.story.split(/(\*[^*]+\*)/).flatMap((s) => s.split(' ').length && s.startsWith('*') ? (s.length < 12 ? [s.slice(1, -1)] : s.slice(1, -1).split(' ')).map((x) => ({ x, hot: true })) : s.split(/(?= )/).flatMap((q) => q.split(' ')).map((x) => ({ x, hot: false }))).filter((s) => s.x);
  // punctuation straight after a number stays with it
  const units: Array<Array<{ x: string; hot: boolean }>> = []; for (const q of words) if (!q.hot && /^[.,]$/.test(q.x[0]) && units.length) { units[units.length - 1].push({ x: q.x, hot: false }); } else units.push([q]);
  const room = wide ? area.h : area.h * 0.54; let size = wide ? 112 : area.h > 1200 ? 128 : 92, lines: typeof units[] = [];
  const set = (hot: boolean) => p.big(hot ? size * 1.06 : size), wide1 = (u: typeof units[number]) => u.reduce((s, q) => { set(q.hot); return s + p.width(q.x); }, 0), sp = () => size * 0.27;
  for (; size > 34; size -= 3) { lines = []; let cur: typeof units = [], at = 0; for (const u of units) { const uw = wide1(u); if (cur.length && at + sp() + uw > w) { lines.push(cur); cur = []; at = 0; } at += (cur.length ? sp() : 0) + uw; cur.push(u); } lines.push(cur); if (lines.length * size * 1.16 <= room && lines.every((l) => l.reduce((s, u) => s + wide1(u) + sp(), -sp()) <= w)) break; }
  const h = lines.length * size * 1.16, top = area.y + 70, draw: Box = wide ? { x: area.x + area.w * 0.56, y: area.y, w: area.w * 0.44, h: area.h } : { x: area.x, y: top + h + 60, w: area.w, h: area.h - h - 130 };
  veil(k, { x: area.x, y: area.y, w, h: h + 80 }, 90); veil(k, { x: area.x, y: area.y + 60, w, h: h + 20 }, 60, 3.6, 'a', p.s.accent); label(k, t.label, area.x, area.y + 34, w, 'left', 40);
  lines.forEach((l, i) => { let x = area.x; const y = top + size + i * size * 1.16; for (const u of l) { for (const q of u) { set(q.hot); const tw = p.width(q.x); if (q.hot) p.text(q.x, x, y, 'left', p.s.accent); else p.text(q.x, x, y); x += tw; } x += sp(); } });
  if (draw.h > 160) t.art(p, draw);
}

/** Curated default typeface per poster so the set mixes all 8 display voices. */
const POSTER_FACE: Record<string, string> = {
  around: 'allo',
  day: 'uncut',
  hours: 'basteleur',
  route: 'anthony',
  routes: 'maple',
  distance: 'backout',
  energy: 'ribes',
  climb: 'basteleur',
  clock: 'maple',
  weekday: 'feroniapi',
  mix: 'basteleur',
  streak: 'anthony',
  heart: 'backout',
  sleep: 'allo',
  steps: 'ribes',
  ridges: 'feroniapi',
  longest: 'uncut',
  insight: 'feroniapi',
  summary: 'allo',
};

/** Each card gets its own curated typeface, falling back to the layout default. */
export function autoFace(item: Poster, _src: Source, _look: Pick<Look, 'unit'>, layout: LayoutId) {
  return faceById(POSTER_FACE[item.id] ?? LAYOUTS.find((l) => l.id === layout)!.face);
}

/** Draws a picture to fill the canvas, whatever its pixel size. */
export function drawPoster(el: HTMLCanvasElement, item: Poster, src: Source, look: Look, time = 0) {
  const c = el.getContext('2d')!, { scheme: s, format: f, shape, only } = look, W = f.w, H = f.h, scale = el.width / W, layout = look.layout ?? item.layout;
  const face = look.face ?? autoFace(item, src, look, layout), p = new Pen(c, s, face), full = shape === 'full' || !!only, circle = shape === 'circle' && !full, wide = W > H && !circle;
  c.setTransform(scale, 0, 0, scale, 0, 0); c.clearRect(0, 0, W, H);
  const edge = 44, availW = W - edge * 2, availH = H - edge - 118, D = Math.min(availW, availH);
  const b: Box = full ? { x: 0, y: 0, w: W, h: H } : circle ? { x: (W - D) / 2, y: edge + (availH - D) / 2, w: D, h: D } : { x: edge, y: edge, w: availW, h: availH };
  if (!full) { c.fillStyle = s.frame; c.fillRect(0, 0, W, H + 3); }
  c.save(); outline(c, full ? 'full' : shape, b); c.clip();
  if (only !== 'sticker') {
    paintBackground(c, s, b.x, b.y, b.w, b.h + (full ? 3 : 0), look.seed, time, scale);
    if (look.photo) { const ph = look.photo, z = Math.max(b.w / ph.width, b.h / ph.height); c.save(); if (!p.dark) c.globalCompositeOperation = 'multiply'; c.drawImage(ph, b.x + (b.w - ph.width * z) / 2, b.y + (b.h - ph.height * z) / 2, ph.width * z, ph.height * z); c.restore(); }
  }
  if (only !== 'background') {
    const t = item.make(src, look.unit, look.hideEnds), M = full ? 84 : 64, foot = full ? 150 : 70, top = b.y + (shape === 'arch' && !full ? (wide ? 90 : 190) : shape === 'dip' && !full ? b.h * 0.11 + 60 : H > 1500 ? 130 : 84);
    const inset = Math.round(b.w * 0.168);
    const area: Box = circle ? { x: b.x + inset, y: b.y + inset, w: b.w - inset * 2, h: b.h - inset * 2 } : { x: b.x + M, y: top, w: b.w - M * 2, h: b.y + b.h - foot - top };
    const k: Ctx = { p, t, look, b, wide, circle, key: `${item.id}${s.id}${f.id}${shape}${look.seed}${layout}${face.id}${look.words}${look.unit}${look.photo ? `${look.photo.width}x${look.photo.height}` : ''}${t.big}${t.say.length}` };
    ({ dial, poster, tiles, journal })[layout](k, area);
    c.restore(); c.save();
    const fy = H - (full ? 62 : 46), fx = full ? M : edge + 8; if (full) veil(k, { x: fx, y: fy - 34, w: W - fx * 2, h: 48 }, 30, 4.6, 'f');
    p.font(32, 700); p.text(look.name?.trim() ? look.name.trim() : 'splits', fx, fy); p.font(30, 550); p.text([src.w.sample ? 'sample data' : span(src.w), look.name?.trim() && 'splits'].filter(Boolean).join('  ·  '), W - fx, fy, 'right');
  }
  c.restore();
  if (only !== 'sticker') { c.save(); c.globalCompositeOperation = 'overlay'; c.globalAlpha = 0.13; const pat = c.createPattern(grainTile(), 'repeat')!; pat.setTransform(new DOMMatrix().scale(1.4)); c.fillStyle = pat; c.fillRect(0, 0, W, H + 3); c.restore(); }
}
