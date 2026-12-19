// Routes, from the GPX or TCX file Garmin Connect gives you for one activity.
// Read with plain text matching, so it works the same in the browser and in tests.

import { sportOf } from './ingest';
import type { Activity, Route } from './types';

const R = 6371000, rad = Math.PI / 180;
export function metres(a: [number, number], b: [number, number]) {
  const s = Math.sin(((b[0] - a[0]) * rad) / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(((b[1] - a[1]) * rad) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}
const plain = (s?: string) => s?.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&');
const tag = (s: string, name: string) => s.match(new RegExp(`<(?:\\w+:)?${name}[^>]*>\\s*(?:<!\\[CDATA\\[)?([^<\\]]*)`, 'i'))?.[1]?.trim();

export function parseRoute(text: string, file = ''): Route | null {
  const points: Route['points'] = [], times: number[] = [];
  const add = (lat: number, lon: number, ele: string | undefined, time: string | undefined) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || (!lat && !lon)) return;
    const e = ele === undefined || ele === '' ? NaN : Number(ele), t = time ? Date.parse(time) : NaN;
    points.push([lat, lon, e]); if (!Number.isNaN(t)) times.push(t);
  };
  const tcx = /<TrainingCenterDatabase/i.test(text);
  if (tcx) for (const [p] of text.matchAll(/<Trackpoint[\s>][\s\S]*?<\/Trackpoint>/gi)) add(Number(tag(p, 'LatitudeDegrees') ?? NaN), Number(tag(p, 'LongitudeDegrees') ?? NaN), tag(p, 'AltitudeMeters'), tag(p, 'Time'));
  else for (const [, attrs, body = ''] of text.matchAll(/<(?:trkpt|rtept)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:trkpt|rtept)>)/gi)) add(Number(attrs.match(/\blat="([^"]+)"/i)?.[1] ?? NaN), Number(attrs.match(/\blon="([^"]+)"/i)?.[1] ?? NaN), tag(body, 'ele'), tag(body, 'time'));
  if (points.length < 2) return null;
  const head = text.slice(Math.max(0, text.search(/<trk[\s>]/i)));
  const kind = tcx ? text.match(/<Activity\s+Sport="([^"]+)"/i)?.[1] : tag(head, 'type');
  return { name: (tcx ? '' : plain(tag(head, 'name'))) || file.replace(/\.\w+$/, ''), sport: sportOf(kind ?? tag(head, 'name') ?? ''), start: times.length ? times[0] - new Date(times[0]).getTimezoneOffset() * 60000 : undefined, durationS: times.length > 1 ? (times[times.length - 1] - times[0]) / 1000 : undefined, points, ...measure(points) };
}

/** Distance, and climbing with the barometer's jitter ignored: a rise counts once it passes 3 m. */
export function measure(points: Route['points']) {
  let distanceM = 0, ascentM = 0, low = NaN, high = -Infinity;
  points.forEach((p, i) => {
    if (i) distanceM += metres([points[i - 1][0], points[i - 1][1]], [p[0], p[1]]);
    const e = p[2]; if (Number.isNaN(e)) return;
    high = Math.max(high, e);
    if (Number.isNaN(low) || e < low) low = e; else if (e - low >= 3) { ascentM += e - low; low = e; }
  });
  return { distanceM, ascentM, highM: Number.isFinite(high) ? high : undefined };
}

/** The route without its first and last stretch, so a shared picture doesn't point at a front door. */
export function trimEnds(points: Route['points'], m: number): Route['points'] {
  const total = measure(points).distanceM, cut = Math.min(m, total * 0.2);
  let at = 0; const out: Route['points'] = [];
  points.forEach((p, i) => { if (i) at += metres([points[i - 1][0], points[i - 1][1]], [p[0], p[1]]); if (at >= cut && at <= total - cut) out.push(p); });
  return out.length > 1 ? out : points;
}

/** Flat x, y in metres, north up. */
export function flat(points: Route['points']): Array<[number, number]> {
  const lat0 = points.reduce((s, p) => s + p[0], 0) / points.length, lon0 = points[0][1], k = Math.cos(lat0 * rad);
  return points.map(([lat, lon]) => { let d = lon - lon0; if (d > 180) d -= 360; if (d < -180) d += 360; return [d * rad * R * k, -(lat - lat0) * rad * R]; });
}

/** Adds routes to activities already read; one that isn't there yet becomes a session of its own. */
export function joinRoutes(activities: Activity[], routes: Route[]): Activity[] {
  const extra = routes.filter((r) => r.start && r.durationS && r.durationS >= 60 && !activities.some((a) => Math.abs(a.start - r.start!) < 14 * 3600000 && Math.abs(a.distanceM - r.distanceM) < r.distanceM * 0.05))
    .map((r): Activity => ({ start: r.start!, sport: r.sport, name: r.name, durationS: r.durationS!, distanceM: r.distanceM, ascentM: r.ascentM }));
  return [...activities, ...extra].sort((a, b) => a.start - b.start);
}
