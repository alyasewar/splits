import type { ActivityType, DataQuality, FilterState, HealthRecord, Insight, MetricKey, NormalizedData } from './types';

const activities: ActivityType[] = ['Run', 'Ride', 'Strength', 'Walk', 'Swim'];
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const iso = (date: Date) => date.toISOString();

export const metricLabels: Record<MetricKey, string> = {
  sleepScore: 'Sleep Score',
  sleepHours: 'Time asleep',
  hrv: 'HRV',
  restingHr: 'Resting HR',
  bodyBattery: 'Body Battery',
  stress: 'Stress',
  trainingLoad: 'Training load',
  distanceKm: 'Distance',
};

export const metricUnits: Record<MetricKey, string> = {
  sleepScore: '', sleepHours: 'h', hrv: 'ms', restingHr: 'bpm', bodyBattery: '', stress: '', trainingLoad: 'pts', distanceKm: 'km',
};

export const makeDemoData = (): NormalizedData => {
  const records: HealthRecord[] = [];
  const start = new Date('2025-01-01T07:30:00');
  for (let i = 0; i < 180; i += 1) {
    const date = new Date(start); date.setDate(start.getDate() + i);
    const type = activities[i % activities.length];
    const durationMin = type === 'Strength' ? 36 + (i % 26) : type === 'Ride' ? 56 + (i % 92) : 34 + (i % 44);
    const distanceKm = type === 'Ride' ? durationMin * 0.48 : type === 'Run' ? durationMin * 0.145 : type === 'Walk' ? durationMin * 0.09 : 0;
    const load = Math.round(durationMin * (type === 'Run' ? 1.28 : type === 'Ride' ? 1.05 : type === 'Strength' ? .86 : .58) * (.78 + ((i * 7) % 26) / 100));
    const sleepHours = 6.7 + ((i * 5) % 18) / 10 - (i % 17 === 0 ? 1.2 : 0);
    records.push({
      id: `demo-${i}`, timestamp: iso(date), date: date.toISOString().slice(0, 10), type, title: `${type} session`, durationMin, distanceKm,
      paceSecPerKm: type === 'Run' ? 390 + ((i * 11) % 55) : undefined, powerW: type === 'Ride' ? 155 + ((i * 17) % 70) : undefined,
      avgHr: Math.round((type === 'Run' ? 149 : type === 'Ride' ? 137 : 122) + ((i * 13) % 18) - 9), restingHr: 55 + ((i * 17) % 9) + (i % 23 === 0 ? 5 : 0),
      hrv: Math.round(47 + ((i * 11) % 21) - (i % 19 === 0 ? 10 : 0)), sleepScore: Math.round(clamp(76 + ((i * 23) % 19) - (i % 13 === 0 ? 18 : 0), 42, 96)),
      sleepHours: Math.round(sleepHours * 10) / 10, remHours: 1.3 + ((i * 3) % 12) / 10, deepHours: .45 + ((i * 7) % 9) / 10, coreHours: 4.1 + ((i * 2) % 12) / 10,
      awakenings: 1 + (i % 4), heartRateDip: 18 + ((i * 3) % 12), bodyBattery: Math.round(clamp(76 + ((i * 19) % 22) - (i % 17 === 0 ? 28 : 0), 18, 98)),
      stress: Math.round(24 + ((i * 7) % 38)), trainingLoad: load, calories: Math.round(durationMin * 8.6), elevationM: Math.round(distanceKm * 6), kind: 'activity',
    });
  }
  return { records, isDemo: true, quality: qualityFor(records, ['demo data']) };
};

const qualityFor = (records: HealthRecord[], sourceFiles: string[], rawRows = records.length): DataQuality => {
  const coverage: Partial<Record<MetricKey, number>> = {};
  const metrics: MetricKey[] = ['sleepScore', 'sleepHours', 'hrv', 'restingHr', 'bodyBattery', 'stress', 'trainingLoad', 'distanceKm'];
  for (const metric of metrics) coverage[metric] = records.length ? Math.round(records.filter((record) => Number.isFinite(record[metric])).length / records.length * 100) : 0;
  const sorted = records.map((record) => record.date).sort();
  return { sourceFiles, rawRows, normalizedRows: records.length, duplicateRows: Math.max(0, rawRows - records.length), dateStart: sorted[0], dateEnd: sorted.at(-1), coverage, warnings: [] };
};

const normalizeKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
const rawField = (row: Record<string, unknown>, names: string[]) => {
  const entries = Object.entries(row).reduce<Record<string, unknown>>((result, [key, value]) => { result[normalizeKey(key)] = value; return result; }, {});
  return names.map(normalizeKey).map((name) => entries[name]).find((value) => value !== undefined && value !== null && value !== '');
};
const num = (value: unknown) => { const match = String(value ?? '').replace(/,/g, '').match(/-?\d+(?:\.\d+)?/); return match ? Number(match[0]) : 0; };
const duration = (value: unknown) => { if (typeof value === 'number') return value > 10000 ? value / 60 : value; const parts = String(value ?? '').split(':').map(Number); if (parts.length === 3 && parts.every(Number.isFinite)) return parts[0] * 60 + parts[1] + parts[2] / 60; if (parts.length === 2 && parts.every(Number.isFinite)) return parts[0] + parts[1] / 60; return num(value); };
const activityType = (value: unknown): ActivityType => { const text = String(value ?? '').toLowerCase(); if (text.includes('run')) return 'Run'; if (text.includes('bike') || text.includes('ride') || text.includes('cycl')) return 'Ride'; if (text.includes('strength')) return 'Strength'; if (text.includes('walk') || text.includes('hike')) return 'Walk'; if (text.includes('swim')) return 'Swim'; return 'Other'; };

export const normalizeRows = (rows: Record<string, unknown>[], sourceFile = 'import'): HealthRecord[] => rows.map((row, index) => {
  const dateValue = rawField(row, ['date', 'startTimeLocal', 'startTime', 'activityDate', 'beginTimestamp']);
  const date = new Date(String(dateValue ?? '')); const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const durationMin = duration(rawField(row, ['duration', 'elapsedTime', 'movingTime', 'time', 'totalTime']));
  const distanceRaw = num(rawField(row, ['distance', 'distanceKm', 'totalDistance'])); const distanceKm = /mi|mile/i.test(Object.keys(row).find((key) => normalizeKey(key).includes('distance')) ?? '') ? distanceRaw * 1.60934 : distanceRaw > 1000 ? distanceRaw / 1000 : distanceRaw;
  const sleepHours = duration(rawField(row, ['sleepHours', 'sleepDuration', 'totalSleepTime', 'timeAsleep']));
  const type = activityType(rawField(row, ['activityType', 'activityTypeName', 'sport', 'type']));
  const hasActivity = Boolean(rawField(row, ['activityType', 'activityTypeName', 'sport', 'distance', 'trainingLoad', 'averageHeartRate'])) || durationMin > 0;
  const trainingLoad = num(rawField(row, ['trainingLoad', 'load', 'aerobicTrainingEffect'])) || Math.round(durationMin * (type === 'Run' ? 1.25 : type === 'Ride' ? 1.05 : .8));
  return { id: `${sourceFile}-${index}`, timestamp: safeDate.toISOString(), date: safeDate.toISOString().slice(0, 10), type, title: String(rawField(row, ['title', 'activityName', 'name']) ?? `${type} session`), durationMin, distanceKm, paceSecPerKm: num(rawField(row, ['avgPace', 'pace', 'averagePace'])) || undefined, powerW: num(rawField(row, ['avgPower', 'averagePower', 'power'])) || undefined, avgHr: num(rawField(row, ['avgHr', 'averageHr', 'averageHeartRate', 'heartRate'])) || undefined, restingHr: num(rawField(row, ['restingHr', 'restingHeartRate', 'rhr'])) || undefined, hrv: num(rawField(row, ['hrv', 'hrvMs', 'heartRateVariability'])) || undefined, sleepScore: num(rawField(row, ['sleepScore', 'sleepQuality'])) || undefined, sleepHours: sleepHours || undefined, remHours: num(rawField(row, ['rem', 'remSleep', 'remHours'])) || undefined, deepHours: num(rawField(row, ['deep', 'deepSleep', 'deepHours'])) || undefined, coreHours: num(rawField(row, ['core', 'coreSleep', 'coreHours'])) || undefined, awakenings: num(rawField(row, ['awakenings', 'awakeCount'])) || undefined, heartRateDip: num(rawField(row, ['heartRateDip', 'hrDip'])) || undefined, bodyBattery: num(rawField(row, ['bodyBattery', 'bodyBatteryValue'])) || undefined, stress: num(rawField(row, ['stress', 'stressLevel', 'averageStress'])) || undefined, trainingLoad: trainingLoad || undefined, calories: num(rawField(row, ['calories', 'totalCalories'])) || undefined, elevationM: num(rawField(row, ['elevationGain', 'elevation', 'totalAscent'])) || undefined, sourceFile, sourceRow: index + 2, kind: hasActivity ? 'activity' : 'health' };
});

export const parseDelimited = (text: string): Record<string, unknown>[] => {
  const rows = text.split(/\r?\n/).filter(Boolean); if (rows.length < 2) return [];
  const parseLine = (line: string) => { const result: string[] = []; let cell = ''; let quote = false; for (let i = 0; i < line.length; i += 1) { const char = line[i]; if (char === '"' && line[i + 1] === '"') { cell += '"'; i += 1; } else if (char === '"') quote = !quote; else if (char === ',' && !quote) { result.push(cell); cell = ''; } else cell += char; } result.push(cell); return result; };
  const headers = parseLine(rows[0]).map((value) => value.trim()); return rows.slice(1).map((line) => parseLine(line).reduce<Record<string, unknown>>((result, value, index) => { result[headers[index] ?? `field${index}`] = value.trim(); return result; }, {}));
};

export const parseImportText = (text: string, name: string): NormalizedData => {
  let rows: Record<string, unknown>[] = [];
  if (name.toLowerCase().endsWith('.json')) { const parsed: unknown = JSON.parse(text); if (Array.isArray(parsed)) rows = parsed as Record<string, unknown>[]; else if (parsed && typeof parsed === 'object') { const object = parsed as Record<string, unknown>; rows = (['activities', 'activityList', 'records', 'data', 'sleep'].map((key) => object[key]).find(Array.isArray) as Record<string, unknown>[] | undefined) ?? [object]; } }
  else rows = parseDelimited(text);
  const records = normalizeRows(rows, name); return { records, quality: qualityFor(records, [name], rows.length), isDemo: false };
};

export const applyFilters = (records: HealthRecord[], filters: FilterState) => records.filter((record) => record.date >= filters.start && record.date <= filters.end && (filters.showMissing || record[filters.metric] !== undefined) && (filters.activityTypes.length === 0 || filters.activityTypes.includes(record.type)));
const median = (values: number[]) => { const sorted = [...values].sort((a, b) => a - b); if (!sorted.length) return 0; const middle = Math.floor(sorted.length / 2); return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2; };
const average = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

export const summarize = (records: HealthRecord[], metric: MetricKey) => { const values = records.map((record) => record[metric]).filter((value): value is number => typeof value === 'number' && Number.isFinite(value)); const baseline = median(values.slice(0, Math.max(1, Math.floor(values.length * .7)))); const current = average(values.slice(-7)); return { current, baseline, delta: baseline ? (current / baseline - 1) * 100 : 0, count: values.length, values }; };

export const insightsFor = (records: HealthRecord[], filters: FilterState): Insight[] => {
  const relevant = applyFilters(records, filters); const sleep = summarize(relevant, 'sleepHours'); const hrv = summarize(relevant, 'hrv'); const load = summarize(relevant, 'trainingLoad'); const body = summarize(relevant, 'bodyBattery');
  const insights: Insight[] = [];
  if (sleep.count) insights.push({ id: 'sleep-baseline', domain: 'sleep', title: `${sleep.current.toFixed(1)}h average sleep in the current window`, detail: `${Math.abs(sleep.delta).toFixed(0)}% ${sleep.delta >= 0 ? 'above' : 'below'} your personal baseline.`, evidence: `${sleep.count} measured records · 28-day median baseline`, status: sleep.delta >= -5 ? 'positive' : 'watch', coverage: `${Math.round(sleep.count / Math.max(relevant.length, 1) * 100)}% coverage` });
  if (hrv.count) insights.push({ id: 'hrv-baseline', domain: 'heart', title: `HRV is ${hrv.delta >= 0 ? 'above' : 'below'} your baseline`, detail: `${Math.round(hrv.current)} ms latest 7-reading average vs ${Math.round(hrv.baseline)} ms baseline.`, evidence: `${hrv.count} paired HRV records · personal baseline`, status: hrv.delta >= 0 ? 'positive' : 'watch', coverage: `${Math.round(hrv.count / Math.max(relevant.length, 1) * 100)}% coverage` });
  if (load.count && sleep.count) insights.push({ id: 'load-sleep', domain: 'training', title: 'Sleep and load move together in this window', detail: `The Lab will show the exact paired days and lagged comparison instead of implying causation.`, evidence: `${load.count} load records · ${sleep.count} sleep records · minimum 14 pairs for correlation`, status: 'neutral', coverage: 'correlation enabled when coverage is sufficient' });
  if (body.count) insights.push({ id: 'battery', domain: 'recovery', title: `Body Battery is ${body.current >= body.baseline ? 'holding above' : 'running below'} baseline`, detail: `${Math.round(body.current)} latest average vs ${Math.round(body.baseline)} personal baseline.`, evidence: `${body.count} measured records · current period`, status: body.current >= body.baseline ? 'positive' : 'watch', coverage: `${Math.round(body.count / Math.max(relevant.length, 1) * 100)}% coverage` });
  return insights;
};
