import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import type { Activity, Dataset } from '../lib/types';
import { isoDay } from '../lib/ingest';
import { DOW, dateLabel, hm, MONTHS, pace, SPORT_LABEL, type Wrap } from '../lib/wrap';
import {
  biggestWeek, dayRows, GROUP_COLOR, GROUP_LABEL, groupOf, GROUPS, median, rolling, trend, weekGrid,
  type Best, type DayRow, type Group, type Metric,
} from '../lib/year';
import './year.css';

const nf = (n: number, d = 0) => n.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d });
const dur = (s: number) => (s < 3600 ? `${Math.round(s / 60)} min` : hm(s / 3600));
const longDate = (date: string) => { const d = new Date(Date.parse(date)); return `${DOW[(d.getUTCDay() + 6) % 7]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
const timeOf = (ms: number) => new Date(ms).toISOString().slice(11, 16);

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export function Year({ data, w, onDay }: { data: Dataset; w: Wrap; onDay: (date: string) => void }) {
  const rows = useMemo(() => dayRows(data, w.period), [data, w.period]);
  const acts = useMemo(() => rows.flatMap((r) => r.acts), [rows]);
  const present = useMemo(() => GROUPS.filter((g) => acts.some((a) => groupOf(a.sport) === g)), [acts]);
  const [group, setGroup] = useState<Group | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const shown = useMemo(() => (group ? acts.filter((a) => groupOf(a.sport) === group) : acts), [acts, group]);
  const chart = useRef<HTMLElement>(null);

  const start = useMemo(() => (w.longest ? isoDay(w.longest.start) : rows.at(-1)?.date ?? ''), [w, rows]);
  const day = rows.find((r) => r.date === pinned) ?? rows.find((r) => r.date === start) ?? rows.at(-1);
  const pick = (date: string) => { setPinned(date); chart.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); };

  if (!rows.length || !day) return <main className="year"><p className="empty">Nothing was recorded in this period.</p></main>;

  const top = w.sports[0];
  return (
    <main className="year">
      <section className="opening">
        {w.count > 0
          ? <h1>You moved for <em>{w.hours < 10 ? hm(w.hours) : `${nf(w.hours)} hours`}</em>{rows.length > 1 ? `, on ${nf(w.activeDays)} of ${nf(rows.length)} days` : ' in one day'}.</h1>
          : <h1>{nf(rows.length)} days of sleep, steps and heart rate.</h1>}
        {top && (
          <p>
            Mostly {SPORT_LABEL[top.sport].toLowerCase()}: {top.km > 1 ? `${nf(top.km)} km over ` : ''}{nf(top.count)} session{top.count === 1 ? '' : 's'}.
            {rows.length > 60 && ` ${MONTHS[w.bestMonth]} was your biggest month, with ${nf(w.months[w.bestMonth])} hours.`}
            {w.streak.length > 2 && ` Your longest streak was ${w.streak.length} active days, from ${dateLabel(w.streak.from)} to ${dateLabel(w.streak.to)}.`}
          </p>
        )}
      </section>

      <section className="days" ref={chart} aria-label="Day by day">
        <DayReading onOpen={() => onDay(day.date)} day={day} longest={!pinned && day.date === start && !!w.longest} />
        {present.length > 1 && (
          <div className="filter" role="group" aria-label="Show one kind of activity">
            <button aria-pressed={!group} onClick={() => setGroup(null)}>Everything</button>
            {present.map((g) => (
              <button key={g} aria-pressed={group === g} onClick={() => setGroup(group === g ? null : g)}>
                <i style={{ background: GROUP_COLOR[g] }} />{GROUP_LABEL[g]}
              </button>
            ))}
          </div>
        )}
        <Lanes rows={rows} group={group} day={day} onDay={setPinned} />
      </section>

      {shown.length >= 9 && <TrendChart key={`trend-${group}`} acts={shown} group={group} top={groupOf(top.sport)} onDay={pick} />}

      <div className="pair">
        {shown.length >= 10 && <WhenGrid acts={shown} group={group} />}
        <Bests w={w} rows={rows} onDay={onDay} />
      </div>

      {w.patterns.length > 0 && (
        <section className="goes">
          <h2>What tends to go together</h2>
          <p className="note">These are averages on your own days. They can't tell you what caused what.</p>
          <ul>{w.patterns.map((p) => <li key={p.title}><h3>{p.title}</h3><p>{p.detail} <span>From {p.n}.</span></p></li>)}</ul>
        </section>
      )}

      {shown.length > 0 && <Log key={`log-${group}`} acts={shown} group={group} current={day.date} onDay={pick} />}
      <footer className="year-foot">{w.sample ? 'This is a made-up year. ' : ''}Everything on this page was worked out in your browser. Heart rate, sleep and calories are your watch's estimates, not medical measurements. Not affiliated with Garmin.</footer>
    </main>
  );
}

// ---------------------------------------------------------------------------

function DayReading({ day, longest, onOpen }: { day: DayRow; longest: boolean; onOpen: () => void }) {
  const facts: Array<[string, string | undefined]> = [
    ['slept', day.sleepH !== undefined ? hm(day.sleepH) : undefined],
    ['resting heart rate', day.rhr ? `${Math.round(day.rhr)} bpm` : undefined],
    ['steps', day.steps ? nf(day.steps) : undefined],
    ['stress', day.stress !== undefined ? `${Math.round(day.stress)} of 100` : undefined],
  ];
  return (
    <div className="reading" aria-live="polite">
      <h2>{longest ? 'Your longest session: ' : ''}{longDate(day.date)} <button className="open-day" onClick={onOpen}>Open the day</button></h2>
      <div className="reading-acts">
        {day.acts.length === 0 && <p>Nothing recorded: a rest day.</p>}
        {day.acts.map((a) => (
          <p key={a.start}>
            <i style={{ background: GROUP_COLOR[groupOf(a.sport)] }} />
            <b>{a.name || SPORT_LABEL[a.sport]}</b>{' '}
            {[a.distanceM > 100 && `${nf(a.distanceM / 1000, 1)} km`, dur(a.durationS), a.sport === 'run' && a.distanceM >= 1000 && pace(a.durationS / (a.distanceM / 1000)), a.avgHr && `${Math.round(a.avgHr)} bpm`, a.ascentM && a.ascentM >= 50 && `${nf(a.ascentM)} m up`].filter(Boolean).join(', ')}
            {' '}<span>at {timeOf(a.start)}</span>
          </p>
        ))}
      </div>
      <dl>{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </div>
  );
}

const DAY = 86400000;

/** Three measures on one time axis, so a bad week can be read straight down. */
function Lanes({ rows, group, day, onDay }: { rows: DayRow[]; group: Group | null; day: DayRow; onDay: (d: string) => void }) {
  const [ref, outer] = useWidth<HTMLDivElement>();
  const W = Math.max(outer, 720), L = 0, R = 64, plot = W - L - R;
  const step = plot / rows.length;
  const x = (i: number) => L + i * step;
  const di = rows.indexOf(day);

  const hasSleep = rows.some((r) => r.sleepH !== undefined), hasRhr = rows.some((r) => r.rhr !== undefined);
  const A = { top: 22, h: 190 };
  const B = { top: A.top + A.h + 54, h: 84 };
  const C = { top: hasSleep ? B.top + B.h + 46 : B.top, h: 84 };
  const bottom = hasRhr ? C.top + C.h : hasSleep ? B.top + B.h : A.top + A.h;
  const H = bottom + 28;

  const minutes = rows.map((r) => r.acts.filter((a) => !group || groupOf(a.sport) === group).reduce((s, a) => s + a.durationS / 60, 0));
  const maxMin = Math.max(60, ...minutes);
  const unit = maxMin > 480 ? 240 : maxMin > 240 ? 120 : 60;
  const yMax = Math.ceil(maxMin / unit) * unit;
  const months: Array<{ i: number; label: string }> = [];
  rows.forEach((r, i) => { if (i === 0 || new Date(r.t).getUTCDate() === 1) months.push({ i, label: MONTHS[new Date(r.t).getUTCMonth()].slice(0, 3) }); });

  const at = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.max(0, Math.min(rows.length - 1, Math.floor((((e.clientX - r.left) / r.width) * W - L) / step)));
    onDay(rows[i].date);
  };
  const key = (e: KeyboardEvent) => {
    const d = { ArrowRight: 1, ArrowLeft: -1, PageDown: 7, PageUp: -7, Home: -1e6, End: 1e6 }[e.key];
    if (!d) return;
    e.preventDefault();
    onDay(rows[Math.max(0, Math.min(rows.length - 1, di + d))].date);
  };

  return (
    <div className="lanes" ref={ref}>
      {outer > 0 && (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} onPointerDown={at} onPointerMove={(e) => { if (e.pointerType === 'mouse') at(e); }}
          tabIndex={0} role="slider" aria-label="Day" aria-valuemin={0} aria-valuemax={rows.length - 1} aria-valuenow={di} aria-valuetext={longDate(day.date)} onKeyDown={key}>
          <rect x={x(di)} y={A.top - 6} width={Math.max(2, step)} height={bottom - A.top + 6} className="cursor" />
          {months.map((m) => (
            <g key={m.i}>
              <line x1={x(m.i)} x2={x(m.i)} y1={A.top} y2={bottom} className="month-line" />
              {(months[months.indexOf(m) + 1]?.i ?? rows.length) - m.i > 10 && <text x={x(m.i) + 4} y={H - 8}>{m.label}</text>}
            </g>
          ))}

          <text x={L} y={12} className="lane-title">{group ? `${GROUP_LABEL[group]}, time each day` : 'Time moving each day'}</text>
          {Array.from({ length: yMax / unit + 1 }, (_, k) => k * unit).map((v) => {
            const y = A.top + A.h - (v / yMax) * A.h;
            return <g key={v}><line x1={L} x2={L + plot} y1={y} y2={y} className="grid-line" /><text x={L + plot + 8} y={y + 4}>{v / 60 ? `${v / 60} h` : '0'}</text></g>;
          })}
          {rows.map((r, i) => {
            let y = A.top + A.h;
            return GROUPS.filter((g) => !group || g === group).map((g) => {
              const m = r.acts.filter((a) => groupOf(a.sport) === g).reduce((s, a) => s + a.durationS / 60, 0);
              if (!m) return null;
              const h = (m / yMax) * A.h;
              y -= h;
              return <rect key={`${i}${g}`} x={x(i) + step * 0.12} y={y} width={Math.max(1, step * 0.76)} height={Math.max(1, h - (y + h < A.top + A.h ? 1 : 0))} fill={GROUP_COLOR[g]} />;
            });
          })}

          {hasSleep && <Dots title="Hours asleep, with the two-week average" values={rows.map((r) => r.sleepH)} {...B} x={x} step={step} right={L + plot} unit="h" />}
          {hasRhr && <Dots title="Resting heart rate, with the two-week average" values={rows.map((r) => r.rhr)} {...C} x={x} step={step} right={L + plot} unit="bpm" />}
        </svg>
      )}
      <p className="note">Move along the chart to read any day. With a keyboard, use the arrow keys.</p>
    </div>
  );
}

function Dots({ title, values, top, h, x, step, right, unit }: { title: string; values: Array<number | undefined>; top: number; h: number; x: (i: number) => number; step: number; right: number; unit: string }) {
  const known = values.filter((v): v is number => v !== undefined);
  const lo = Math.floor(Math.min(...known)), hi = Math.ceil(Math.max(...known));
  const y = (v: number) => top + h - ((v - lo) / Math.max(1, hi - lo)) * h;
  const avg = rolling(values);
  let d = '', pen = false;
  avg.forEach((v, i) => {
    if (v === undefined) { pen = false; return; }
    d += `${pen ? 'L' : 'M'}${(x(i) + step / 2).toFixed(1)},${y(v).toFixed(1)}`;
    pen = true;
  });
  const mid = Math.round((lo + hi) / 2);
  return (
    <g>
      <text x={0} y={top - 12} className="lane-title">{title}</text>
      {[lo, mid, hi].map((v) => <g key={v}><line x1={0} x2={right} y1={y(v)} y2={y(v)} className="grid-line" /><text x={right + 8} y={y(v) + 4}>{v} {unit}</text></g>)}
      {values.map((v, i) => v !== undefined && <circle key={i} cx={x(i) + step / 2} cy={y(v)} r={1.4} className="faint" />)}
      <path d={d} className="avg" />
    </g>
  );
}

// ---------------------------------------------------------------------------

const METRIC_LABEL: Record<Metric, string> = { pace: 'Pace', distance: 'Distance', duration: 'Duration', hr: 'Heart rate' };
const show = (v: number, m: Metric, g: Group) =>
  m === 'pace' ? (g === 'ride' ? `${nf(3600 / v, 1)} km/h` : pace(v)) : m === 'distance' ? `${nf(v, 1)} km` : m === 'hr' ? `${Math.round(v)} bpm` : dur(v * 60);

function TrendChart({ acts, group, top, onDay }: { acts: Activity[]; group: Group | null; top: Group; onDay: (d: string) => void }) {
  const g = group ?? top;
  const mine = useMemo(() => acts.filter((a) => groupOf(a.sport) === g), [acts, g]);
  const options = useMemo(() => (['pace', 'distance', 'duration', 'hr'] as Metric[]).filter((m) => (m !== 'pace' || g === 'run' || g === 'ride') && trend(mine, m).points.length >= 9), [mine, g]);
  const [chosen, setChosen] = useState<Metric | null>(null);
  const m = chosen && options.includes(chosen) ? chosen : options[0];
  const t = useMemo(() => trend(mine, m ?? 'duration'), [mine, m]);
  const [ref, outer] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  if (!m) return null;

  const W = Math.max(outer, 320), R = 74, H = 250, T = 14, B = 26, plot = W - R;
  const vs = t.points.map((p) => p.v), lo = Math.min(...vs), hi = Math.max(...vs), pad = (hi - lo) * 0.06 || 1;
  const up = (v: number) => (m === 'pace' ? -v : v); // quicker sits higher
  const a0 = Math.min(up(lo - pad), up(hi + pad)), a1 = Math.max(up(lo - pad), up(hi + pad));
  const y = (v: number) => T + (1 - (up(v) - a0) / (a1 - a0)) * (H - T - B);
  const t0 = t.points[0].a.start, t1 = t.points.at(-1)!.a.start;
  const x = (ms: number) => 6 + ((ms - t0) / Math.max(1, t1 - t0)) * (plot - 12);
  const first = t.points.slice(0, t.n), last = t.points.slice(-t.n);

  const name = { run: 'runs', ride: 'rides', foot: 'walks and hikes', strength: 'strength sessions', other: 'other sessions' }[g];
  const diff = t.late - t.early, rel = Math.abs(diff) / t.early;
  const word = { pace: diff < 0 ? 'quicker' : 'slower', distance: diff > 0 ? 'longer' : 'shorter', duration: diff > 0 ? 'longer' : 'shorter', hr: diff > 0 ? 'at a higher heart rate' : 'at a lower heart rate' }[m];
  const title = rel < 0.015 ? `Your ${name} held steady` : `Your ${name} got ${word}`;
  const near = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    let best = 0, bd = Infinity;
    t.points.forEach((p, i) => { const d = (x(p.a.start) - px) ** 2 + (y(p.v) - py) ** 2; if (d < bd) { bd = d; best = i; } });
    return bd < 900 ? best : null;
  };
  const h = hover !== null ? t.points[hover] : null;

  return (
    <section className="trend">
      <div className="section-head">
        <h2>{title}</h2>
        {options.length > 1 && <div className="filter" role="group" aria-label="Measure">{options.map((o) => <button key={o} aria-pressed={o === m} onClick={() => { setChosen(o); setHover(null); }}>{o === 'pace' && g === 'ride' ? 'Speed' : METRIC_LABEL[o]}</button>)}</div>}
      </div>
      <p className="note">
        Typically {show(t.early, m, g)} over the first {t.n}, {show(t.late, m, g)} over the last {t.n}. Each dot is one session{m === 'pace' ? ', and higher is quicker' : ''}.
      </p>
      <div className="trend-plot" ref={ref}>
        {outer > 0 && (
          <svg width={W} height={H} onPointerMove={(e) => setHover(near(e))} onPointerLeave={() => setHover(null)} onClick={(e) => { const i = near(e as unknown as PointerEvent<SVGSVGElement>); if (i !== null) onDay(isoDay(t.points[i].a.start)); }} role="img" aria-label={`${title}. Every session is listed in the log below.`}>
            {[lo, median(vs), hi].map((v) => <g key={v}><line x1={0} x2={plot} y1={y(v)} y2={y(v)} className="grid-line" /><text x={plot + 8} y={y(v) + 4}>{show(v, m, g)}</text></g>)}
            {t.points.map((p, i) => <circle key={p.a.start} cx={x(p.a.start)} cy={y(p.v)} r={i === hover ? 6 : 4} fill={GROUP_COLOR[g]} className="dot" />)}
            {[[first, t.early], [last, t.late]].map(([ps, v], i) => {
              const seg = ps as typeof first;
              return <line key={i} x1={x(seg[0].a.start)} x2={x(seg.at(-1)!.a.start)} y1={y(v as number)} y2={y(v as number)} className="typical" />;
            })}
            <text x={6} y={H - 6}>{dateLabel(t0)}</text><text x={plot - 6} y={H - 6} textAnchor="end">{dateLabel(t1)}</text>
          </svg>
        )}
        {h && <p className="tip" style={{ left: Math.max(80, Math.min(plot - 80, x(h.a.start))), top: y(h.v) }}>{dateLabel(h.a.start)}: {show(h.v, m, g)}</p>}
      </div>
    </section>
  );
}

function WhenGrid({ acts, group }: { acts: Activity[]; group: Group | null }) {
  const { grid, best } = useMemo(() => weekGrid(acts), [acts]);
  const used = grid[0].map((_, hour) => grid.reduce((s, r) => s + r[hour], 0));
  const from = Math.max(0, used.findIndex((n) => n > 0)), to = 23 - [...used].reverse().findIndex((n) => n > 0);
  const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const [d, hr] = hover ?? [best.dow, best.hour];
  return (
    <section className="when">
      <h2>{DOW[best.dow]} at {best.hour}:00 is your slot</h2>
      <p className="note">{grid[d][hr]} {group ? GROUP_LABEL[group].toLowerCase() + ' ' : ''}session{grid[d][hr] === 1 ? '' : 's'} started on a {DOW[d]} between {hr}:00 and {hr + 1}:00.</p>
      <table onPointerLeave={() => setHover(null)}>
        <thead><tr><td />{hours.map((h) => <th key={h} scope="col">{(h - from) % 3 === 0 ? h : ''}</th>)}</tr></thead>
        <tbody>
          {grid.map((r, dow) => (
            <tr key={dow}><th scope="row">{DOW[dow].slice(0, 3)}</th>
              {hours.map((h) => <td key={h} onPointerEnter={() => setHover([dow, h])}><i style={{ opacity: r[h] ? 0.18 + 0.82 * (r[h] / best.n) : undefined }} className={r[h] ? 'some' : ''}><span>{r[h]}</span></i></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

const BLOBS: Array<[string, string]> = [
  ['#ffb088', '58% 42% 46% 54% / 48% 56% 44% 52%'], ['#d6f24a', '44% 56% 60% 40% / 56% 46% 54% 44%'],
  ['#c9b8ff', '52% 48% 40% 60% / 60% 44% 56% 40%'], ['#9fd6f5', '62% 38% 54% 46% / 46% 58% 42% 54%'],
  ['#ffa9ad', '46% 54% 48% 52% / 40% 52% 48% 60%'], ['#f7cf6b', '54% 46% 62% 38% / 52% 40% 60% 48%'],
  ['#a5dcc0', '40% 60% 50% 50% / 54% 48% 52% 46%'],
];

function Bests({ w, rows, onDay }: { w: Wrap; rows: DayRow[]; onDay: (d: string) => void }) {
  const climb = [...rows.flatMap((r) => r.acts)].sort((a, b) => (b.ascentM ?? 0) - (a.ascentM ?? 0))[0];
  const week = biggestWeek(rows);
  const sleep = [...rows].filter((r) => r.sleepH).sort((a, b) => b.sleepH! - a.sleepH!)[0];
  const list: Best[] = [];
  if (w.longest) list.push({ label: 'Longest session', value: dur(w.longest.durationS), note: SPORT_LABEL[w.longest.sport], date: isoDay(w.longest.start) });
  if (w.farthest) list.push({ label: 'Farthest', value: `${nf(w.farthest.distanceM / 1000, 1)} km`, note: SPORT_LABEL[w.farthest.sport], date: isoDay(w.farthest.start) });
  if (w.fastest) list.push({ label: 'Quickest run over 3 km', value: pace(w.fastest.durationS / (w.fastest.distanceM / 1000)), note: `${nf(w.fastest.distanceM / 1000, 1)} km`, date: isoDay(w.fastest.start) });
  if (climb?.ascentM && climb.ascentM >= 50) list.push({ label: 'Most climbing', value: `${nf(climb.ascentM)} m`, note: SPORT_LABEL[climb.sport], date: isoDay(climb.start) });
  if (week.minutes) list.push({ label: 'Biggest week', value: hm(week.minutes / 60), note: 'From', date: isoDay(Math.max(week.t, rows[0].t)) });
  if (w.steps.best) list.push({ label: 'Most steps', value: nf(w.steps.best.steps ?? 0), date: w.steps.best.date });
  if (sleep) list.push({ label: 'Longest sleep', value: hm(sleep.sleepH!), date: sleep.date });
  if (!list.length) return null;
  return (
    <section className="bests">
      <h2>The days to remember</h2>
      <p className="note">Pick one to open that day.</p>
      <ul>
        {list.map((b, i) => (
          <li key={b.label}>
            <button onClick={() => onDay(b.date)} style={{ background: BLOBS[i % BLOBS.length][0], borderRadius: BLOBS[i % BLOBS.length][1] }}>
              <span>{b.label}</span><b>{b.value}</b><span>{b.note === 'From' ? 'From ' : ''}{dateLabel(b.date)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------

type Col = { key: string; label: string; get: (a: Activity) => number | undefined; text: (a: Activity) => ReactNode };
const COLS: Col[] = [
  { key: 'date', label: 'Date', get: (a) => a.start, text: (a) => dateLabel(a.start) },
  { key: 'sport', label: 'Activity', get: () => undefined, text: (a) => <><i style={{ background: GROUP_COLOR[groupOf(a.sport)] }} />{a.name || SPORT_LABEL[a.sport]}</> },
  { key: 'km', label: 'Distance', get: (a) => a.distanceM || undefined, text: (a) => (a.distanceM > 100 ? `${nf(a.distanceM / 1000, 1)} km` : '') },
  { key: 'time', label: 'Time', get: (a) => a.durationS, text: (a) => dur(a.durationS) },
  { key: 'pace', label: 'Pace', get: (a) => (a.distanceM >= 1000 ? a.durationS / a.distanceM : undefined), text: (a) => (a.distanceM >= 1000 && groupOf(a.sport) !== 'other' ? (a.sport === 'ride' ? `${nf(a.distanceM / a.durationS * 3.6, 1)} km/h` : pace(a.durationS / (a.distanceM / 1000))) : '') },
  { key: 'hr', label: 'Heart rate', get: (a) => a.avgHr, text: (a) => (a.avgHr ? `${Math.round(a.avgHr)} bpm` : '') },
  { key: 'up', label: 'Climb', get: (a) => a.ascentM || undefined, text: (a) => (a.ascentM && a.ascentM >= 1 ? `${nf(a.ascentM)} m` : '') },
];

function Log({ acts, group, current, onDay }: { acts: Activity[]; group: Group | null; current: string; onDay: (d: string) => void }) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: 'date', dir: -1 });
  const [all, setAll] = useState(false);
  const col = COLS.find((c) => c.key === sort.key)!;
  const sorted = useMemo(() => [...acts].sort((a, b) => {
    const x = col.get(a), y = col.get(b);
    if (x === undefined || y === undefined) return x === y ? 0 : x === undefined ? 1 : -1;
    return (x - y) * sort.dir;
  }), [acts, col, sort.dir]);
  useEffect(() => setAll(false), [group]);
  const list = all ? sorted : sorted.slice(0, 15);
  return (
    <section className="log">
      <h2>{group ? `Every ${GROUP_LABEL[group].toLowerCase()} session` : 'Every session'}</h2>
      <div className="table">
        <table>
          <thead><tr>{COLS.map((c) => (
            <th key={c.key} scope="col" aria-sort={sort.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
              {c.key === 'sport' ? c.label : <button onClick={() => setSort({ key: c.key, dir: sort.key === c.key ? (-sort.dir as 1 | -1) : c.key === 'pace' ? 1 : -1 })}>{c.label}{sort.key === c.key ? (sort.dir === 1 ? ' ↑' : ' ↓') : ''}</button>}
            </th>
          ))}</tr></thead>
          <tbody>{list.map((a) => (
            <tr key={`${a.start}${a.sport}`} className={isoDay(a.start) === current ? 'on' : ''} onClick={() => onDay(isoDay(a.start))}>
              {COLS.map((c, i) => <td key={c.key}>{i === 0 ? <button>{c.text(a)}</button> : c.text(a)}</td>)}
            </tr>
          ))}</tbody>
        </table>
      </div>
      {sorted.length > 15 && <button className="more" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${sorted.length}`}</button>}
    </section>
  );
}
