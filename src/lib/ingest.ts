// Reads what Garmin hands you, entirely in the browser:
//
// - the full account export ("Export your data"), a ZIP whose DI_CONNECT
//   folder holds summarizedActivities, sleepData and UDS daily summary JSON;
// - the Activities list exported as CSV from Garmin Connect;
// - GPX or TCX files, one per activity, for where you went;
// - loose JSON or CSV files with similar fields.
//
// Field names and units vary between export versions, so the readers look
// for several spellings and pick units by what makes physical sense.

import { unzipSync, strFromU8 } from 'fflate';
import { joinRoutes, parseRoute } from './gpx';
import type { Activity, Dataset, Day, Route, Sleep, Sport } from './types';

type Row = Record<string, unknown>;

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

function pick(row: Row, names: string[]): unknown {
  const want = names.map(key);
  for (const [k, v] of Object.entries(row)) {
    if (v === null || v === undefined || v === '' || v === '--') continue;
    if (want.includes(key(k))) return v;
  }
  return undefined;
}

function num(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v === 'string') {
    const m = v.replace(/,/g, '').match(/-?\d+(\.\d+)?/);
    return m ? Number(m[0]) : undefined;
  }
  if (v && typeof v === 'object') {
    const o = v as Row;
    return num(o.value ?? o.date);
  }
  return undefined;
}

/** "01:02:03", "42:10" or a number of seconds. */
function clockSeconds(v: unknown): number | undefined {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string') return undefined;
  const parts = v.trim().split(':').map(Number);
  if (parts.length >= 2 && parts.every(Number.isFinite)) return parts.reduce((acc, p) => acc * 60 + p, 0);
  return num(v);
}

/** Wall-clock milliseconds from an epoch number or a date string. */
function wallClock(v: unknown): number | undefined {
  if (typeof v === 'number') return v > 1e11 ? v : v * 1000;
  if (typeof v !== 'string') return undefined;
  const m = v.match(/(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d.getTime() - d.getTimezoneOffset() * 60000;
}

export const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function sportOf(v: unknown): Sport {
  let t = v;
  if (t && typeof t === 'object') t = (t as Row).typeKey ?? (t as Row).key ?? '';
  const s = String(t ?? '').toLowerCase();
  if (/swim/.test(s)) return 'swim';
  if (/run|jog|treadmill/.test(s)) return 'run';
  if (/cycl|bike|ride|biking|spin/.test(s)) return 'ride';
  if (/hik|mountain|trek/.test(s)) return 'hike';
  if (/walk/.test(s)) return 'walk';
  if (/strength|weight|gym|hiit|crossfit|cardio/.test(s)) return 'strength';
  if (/yoga|pilates|breath|stretch|mobility/.test(s)) return 'yoga';
  return 'other';
}

// ---------------------------------------------------------------------------
// Classifying rows from anywhere in a file.

function* objects(value: unknown, depth = 0): Generator<Row> {
  if (depth > 5) return;
  if (Array.isArray(value)) {
    for (const v of value) yield* objects(v, depth + 1);
  } else if (value && typeof value === 'object') {
    const o = value as Row;
    yield o;
    for (const v of Object.values(o)) if (v && typeof v === 'object') yield* objects(v, depth + 1);
  }
}

type RawActivity = { row: Row; startLocal?: number; startGmt?: number; duration?: number; distance?: number; sport: Sport; source: 'summary' | 'other' };

function looksLikeActivity(o: Row) {
  return pick(o, ['activityType', 'activityTypeDTO', 'sportType', 'Activity Type']) !== undefined
    && (pick(o, ['duration', 'elapsedDuration', 'movingDuration', 'Time', 'Elapsed Time']) !== undefined);
}
const looksLikeSleep = (o: Row) => pick(o, ['deepSleepSeconds', 'sleepStartTimestampGMT', 'sleepStartTimestampLocal']) !== undefined;
const looksLikeDay = (o: Row) => pick(o, ['calendarDate']) !== undefined
  && pick(o, ['totalSteps', 'restingHeartRate', 'allDayStress', 'bodyBattery']) !== undefined;

function rawActivity(row: Row, source: RawActivity['source']): RawActivity {
  return {
    row,
    source,
    sport: sportOf(pick(row, ['activityType', 'activityTypeDTO', 'sportType', 'Activity Type', 'sport', 'type'])),
    startLocal: wallClock(pick(row, ['startTimeLocal', 'Date', 'startTime', 'start', 'beginTimestamp'])),
    startGmt: wallClock(pick(row, ['startTimeGmt', 'startTimeGMT'])),
    duration: clockSeconds(pick(row, ['duration', 'elapsedDuration', 'Time', 'Elapsed Time', 'movingDuration', 'Moving Time'])),
    distance: num(pick(row, ['distance', 'Distance', 'totalDistance'])),
  };
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};

/**
 * Turn raw activities into clean ones, choosing units for the whole batch:
 * summarizedActivities stores milliseconds and centimetres, the CSV stores
 * clock times and kilometres (or miles).
 */
function settleActivities(raws: RawActivity[], milesHint: boolean): Activity[] {
  if (!raws.length) return [];
  const durs = raws.map((r) => r.duration ?? 0).filter((d) => d > 0);
  const durScale = median(durs) > 20000 ? 0.001 : 1; // ms → s
  const speeds = raws
    .filter((r) => (r.distance ?? 0) > 0 && (r.duration ?? 0) > 0 && ['run', 'ride', 'walk'].includes(r.sport))
    .map((r) => (r.distance as number) / ((r.duration as number) * durScale));
  const s = median(speeds);
  // Scale distance so a typical moving speed lands between 0.5 and 15 m/s:
  // metres, centimetres, kilometres or miles.
  const candidates = [1, 0.01, milesHint ? 1609.344 : 1000];
  const distScale = Number.isFinite(s) ? candidates.find((c) => s * c >= 0.5 && s * c <= 15) ?? 1 : 1;
  const ascentScale = raws.some((r) => r.source === 'summary') ? 0.01 : 1;

  const out: Activity[] = [];
  const seen = new Set<string>();
  for (const r of raws) {
    if (!r.startLocal || !r.duration) continue;
    const durationS = r.duration * durScale;
    if (durationS < 60 || durationS > 3 * 86400) continue;
    const id = `${Math.round(r.startLocal / 60000)}-${r.sport}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const ascent = num(pick(r.row, ['elevationGain', 'Total Ascent', 'totalAscent', 'ascent']));
    out.push({
      start: r.startLocal,
      sport: r.sport,
      name: String(pick(r.row, ['name', 'activityName', 'Title', 'title']) ?? ''),
      durationS,
      distanceM: (r.distance ?? 0) * distScale,
      kcal: num(pick(r.row, ['calories', 'Calories', 'totalCalories'])),
      avgHr: num(pick(r.row, ['avgHr', 'Avg HR', 'averageHR', 'averageHeartRate'])),
      maxHr: num(pick(r.row, ['maxHr', 'Max HR', 'maxHR', 'maxHeartRate'])),
      ascentM: ascent !== undefined ? ascent * ascentScale : undefined,
    });
  }
  return out.sort((a, b) => a.start - b.start);
}

function dayOf(o: Row): Day | null {
  const cd = pick(o, ['calendarDate']);
  const date = typeof cd === 'string' ? cd.slice(0, 10) : cd && typeof cd === 'object' ? String((cd as Row).date ?? '').slice(0, 10) : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  let stress = num(pick(o, ['averageStressLevel', 'avgStress']));
  const ads = o.allDayStress as Row | undefined;
  if (stress === undefined && ads && Array.isArray(ads.aggregatorList)) {
    const total = (ads.aggregatorList as Row[]).find((a) => String(a.type).toUpperCase() === 'TOTAL');
    stress = num(total?.averageStressLevel);
  }
  let batteryHigh = num(pick(o, ['bodyBatteryHighestValue', 'maxBodyBattery']));
  const bb = o.bodyBattery as Row | undefined;
  if (batteryHigh === undefined && bb && Array.isArray(bb.bodyBatteryStatList)) {
    const hi = (bb.bodyBatteryStatList as Row[]).find((a) => String(a.bodyBatteryStatType).toUpperCase() === 'HIGHEST');
    batteryHigh = num(hi?.statsValue);
  }
  const steps = num(pick(o, ['totalSteps']));
  const restingHr = num(pick(o, ['restingHeartRate', 'currentDayRestingHeartRate']));
  return {
    date,
    steps: steps && steps > 0 ? steps : undefined,
    restingHr: restingHr && restingHr > 25 ? restingHr : undefined,
    stress: stress !== undefined && stress >= 0 ? stress : undefined,
    batteryHigh: batteryHigh && batteryHigh > 0 ? batteryHigh : undefined,
  };
}

function sleepOf(o: Row, offsetMs: number): Sleep | null {
  const local = wallClock(pick(o, ['sleepStartTimestampLocal']));
  const gmt = wallClock(pick(o, ['sleepStartTimestampGMT']));
  const endLocal = wallClock(pick(o, ['sleepEndTimestampLocal']));
  const endGmt = wallClock(pick(o, ['sleepEndTimestampGMT']));
  const start = local ?? (gmt !== undefined ? gmt + offsetMs : undefined);
  const end = endLocal ?? (endGmt !== undefined ? endGmt + offsetMs : undefined);
  if (!start || !end || end <= start || end - start > 18 * 3600000) return null;
  const scores = o.sleepScores as Row | undefined;
  return {
    date: isoDay(end),
    start,
    end,
    deepS: num(o.deepSleepSeconds),
    lightS: num(o.lightSleepSeconds),
    remS: num(o.remSleepSeconds),
    awakeS: num(o.awakeSleepSeconds),
    score: num(scores?.overallScore ?? scores?.overall ?? pick(o, ['overallScore', 'sleepScore'])),
  };
}

// ---------------------------------------------------------------------------
// CSV

export function parseCsv(text: string): Row[] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  const [head, ...body] = rows;
  if (!head) return [];
  const h = head.map((x) => x.replace(/^\uFEFF/, '').trim());
  return body.map((r) => Object.fromEntries(h.map((k, i) => [k, (r[i] ?? '').trim()])));
}

// ---------------------------------------------------------------------------

type Loose = { name: string; text: string };

export function fromTexts(files: Loose[]): Dataset {
  const raws: RawActivity[] = [];
  const dayRows: Row[] = [];
  const sleepRows: Row[] = [];
  const routes: Route[] = [];
  let milesHint = false;

  for (const f of files) {
    const lower = f.name.toLowerCase();
    if (/\.(gpx|tcx)$/.test(lower)) { const r = parseRoute(f.text, f.name); if (r) routes.push(r); continue; }
    if (lower.endsWith('.csv')) {
      const rows = parseCsv(f.text);
      if (rows.length && Object.keys(rows[0]).some((k) => /mi\b|miles/i.test(k))) milesHint = true;
      for (const r of rows) {
        if (looksLikeSleep(r)) sleepRows.push(r);
        else if (looksLikeDay(r)) dayRows.push(r);
        else if (pick(r, ['Activity Type', 'activityType', 'sport', 'type']) !== undefined && !/^sleep$/i.test(String(pick(r, ['Activity Type', 'activityType', 'sport', 'type'])))) raws.push(rawActivity(r, 'other'));
      }
      continue;
    }
    if (!lower.endsWith('.json')) continue;
    let json: unknown;
    try { json = JSON.parse(f.text); } catch { continue; }
    const summary = /summarizedactivities/.test(lower);
    for (const o of objects(json)) {
      if (looksLikeSleep(o)) sleepRows.push(o);
      else if (looksLikeDay(o)) dayRows.push(o);
      else if (looksLikeActivity(o)) raws.push(rawActivity(o, summary ? 'summary' : 'other'));
    }
  }

  const activities = joinRoutes(settleActivities(raws, milesHint), routes);

  // Time-zone offset, from activities that carry both local and GMT starts;
  // sleep is often stored in GMT only.
  const offsets = raws.filter((r) => r.startLocal && r.startGmt).map((r) => (r.startLocal as number) - (r.startGmt as number));
  const offsetMs = offsets.length ? Math.round(median(offsets) / 900000) * 900000 : 0;

  const dayMap = new Map<string, Day>();
  for (const r of dayRows) {
    const d = dayOf(r);
    if (d) dayMap.set(d.date, { ...dayMap.get(d.date), ...Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined)) } as Day);
  }
  const sleepMap = new Map<string, Sleep>();
  for (const r of sleepRows) {
    const s = sleepOf(r, offsetMs);
    if (s && (!sleepMap.has(s.date) || (sleepMap.get(s.date)!.end - sleepMap.get(s.date)!.start) < s.end - s.start)) sleepMap.set(s.date, s);
  }

  return {
    activities,
    days: [...dayMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
    sleeps: [...sleepMap.values()].sort((a, b) => a.start - b.start),
    routes,
    files: files.map((f) => f.name),
  };
}

const WANTED = /\.(json|csv|gpx|tcx)$/i;

/** Read dropped files: ZIPs are opened in memory, keeping only the kinds listed above. */
export async function readFiles(list: File[], onProgress?: (msg: string) => void): Promise<Dataset> {
  const texts: Loose[] = [];
  for (const file of list) {
    if (/\.zip$/i.test(file.name)) {
      onProgress?.(`Opening ${file.name}…`);
      const buf = new Uint8Array(await file.arrayBuffer());
      const entries = unzipSync(buf, {
        filter: (f) => WANTED.test(f.name) && !/__MACOSX/.test(f.name)
          && (/\.(gpx|tcx)$/i.test(f.name) || /(summarizedactivities|sleep|uds|activit|wellness|aggregator)/i.test(f.name)) && f.originalSize < 200e6,
      });
      for (const [name, data] of Object.entries(entries)) texts.push({ name: name.split('/').pop() ?? name, text: strFromU8(data) });
    } else if (WANTED.test(file.name)) {
      texts.push({ name: file.name, text: await file.text() });
    }
  }
  onProgress?.(`Reading ${texts.length} file${texts.length === 1 ? '' : 's'}…`);
  return fromTexts(texts);
}
