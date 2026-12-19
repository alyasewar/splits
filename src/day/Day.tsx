import { useEffect, useMemo, useRef } from 'react';
import { DOW, hm, MONTHS, pace, SPORT_LABEL } from '../lib/wrap';
import { groupOf, median, type DayRow } from '../lib/year';
import { rangeOf, streakAt, usualBefore, weekOf, type Usual } from '../lib/day';
import { DayDial, GaugeFace, INK, MiniDial, SleepFace, StepsFace, WeekFace } from './Dials';
import './day.css';

const nf = (n: number, d = 0) => n.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d });
const dur = (s: number) => (s < 3600 ? `${Math.round(s / 60)} min` : hm(s / 3600));
const VERB: Record<string, string> = { run: 'ran', ride: 'rode', walk: 'walked', hike: 'hiked', swim: 'swam' };
const DOING: Record<string, string> = { strength: 'lifted', yoga: 'did yoga', other: 'trained' };

/** The day in a sentence: how you slept against your usual, then what you did. */
export function daySentence(d: DayRow, u: Usual) {
  const out: string[] = [];
  if (d.sleepH !== undefined) {
    const diff = u.sleepH !== undefined ? Math.round((d.sleepH - u.sleepH) * 60) : 0;
    out.push(`You slept ${hm(d.sleepH)}${u.sleepH === undefined ? '' : Math.abs(diff) < 10 ? ', about your usual' : `, ${Math.abs(diff)} minutes ${diff > 0 ? 'more' : 'less'} than usual`}`);
  }
  const did = d.acts.map((a) => (a.distanceM > 500 && VERB[a.sport] ? `${VERB[a.sport]} ${nf(a.distanceM / 1000, 1)} km` : `${VERB[a.sport] ?? DOING[a.sport] ?? 'trained'} for ${dur(a.durationS)}`));
  if (did.length) out.push(`${out.length ? 'then ' : 'You '}${did.length > 1 ? `${did.slice(0, -1).join(', ')} and ${did.at(-1)}` : did[0]}`);
  else if (d.steps) out.push(out.length ? 'and took the day off' : 'You took the day off');
  return out.length ? `${out.join(', ')}.` : 'Nothing was recorded on this day.';
}

const Versus = ({ v, usual, unit, flat }: { v: number; usual?: number; unit: string; flat: number }) => {
  if (usual === undefined) return <>Not enough days yet to know your usual.</>;
  const d = Math.round(v - usual);
  return <>{Math.abs(d) <= flat ? <b>Your usual</b> : <><b>{nf(Math.abs(d))} {unit} {d > 0 ? 'above' : 'below'}</b> your usual</>}</>;
};

export function Day({ rows, index, onIndex }: { rows: DayRow[]; index: number; onIndex: (i: number) => void }) {
  const day = rows[index];
  const usual = useMemo(() => usualBefore(rows, index), [rows, index]);
  const week = weekOf(rows, index), streak = streakAt(rows, index);
  const d = new Date(day.t);
  const rhr = rangeOf(rows, index, (r) => r.rhr), batt = rangeOf(rows, index, (r) => r.battery);
  const strip = useRef<HTMLDivElement>(null);
  const from = Math.max(0, Math.min(rows.length - 21, index - 13)), shown = rows.slice(from, from + 21);

  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>('[aria-current]');
    if (el && strip.current) strip.current.scrollLeft = el.offsetLeft - strip.current.clientWidth / 2 + el.clientWidth / 2;
  }, [index]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, select, dialog')) return;
      const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (by) { e.preventDefault(); onIndex(Math.max(0, Math.min(rows.length - 1, index + by))); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [index, rows.length, onIndex]);

  const eight = rows.slice(Math.max(0, index - ((d.getUTCDay() + 6) % 7) - 49), index - ((d.getUTCDay() + 6) % 7) + 7);
  const weekMin = week.reduce((a, r) => a + (r?.minutes ?? 0), 0);

  return (
    <main className="day">
      <div className="strip" ref={strip} aria-label="Days">
        {shown.map((r, k) => (
          <button key={r.date} aria-current={from + k === index ? 'date' : undefined} onClick={() => onIndex(from + k)} aria-label={`${DOW[(new Date(r.t).getUTCDay() + 6) % 7]} ${new Date(r.t).getUTCDate()} ${MONTHS[new Date(r.t).getUTCMonth()]}`}>
            <span>{DOW[(new Date(r.t).getUTCDay() + 6) % 7].slice(0, 2)}</span>
            <MiniDial day={r} usual={usual} />
            <b>{new Date(r.t).getUTCDate()}</b>
          </button>
        ))}
      </div>

      <section className="face-main">
        <DayDial day={day} usual={usual} />
        <div className="told">
          <div className="step">
            <button onClick={() => onIndex(index - 1)} disabled={index === 0} aria-label="Day before">←</button>
            <button onClick={() => onIndex(index + 1)} disabled={index === rows.length - 1} aria-label="Day after">→</button>
            <span>{DOW[(d.getUTCDay() + 6) % 7]}</span>
          </div>
          <h1>{d.getUTCDate()} {MONTHS[d.getUTCMonth()]}</h1>
          <p className="sentence">{daySentence(day, usual)}</p>
          {day.acts.length > 0 && (
            <ul className="did">
              {day.acts.map((a) => (
                <li key={`${a.start}${a.sport}`} style={{ ['--c' as string]: INK[groupOf(a.sport)] }}>
                  <b>{a.name || SPORT_LABEL[a.sport]}</b>
                  <span>{[new Date(a.start).toISOString().slice(11, 16), dur(a.durationS), a.sport === 'run' && a.distanceM > 1000 && pace(a.durationS / (a.distanceM / 1000)), a.avgHr && `${Math.round(a.avgHr)} bpm`, a.ascentM && a.ascentM >= 50 && `${nf(a.ascentM)} m up`].filter(Boolean).join('  ')}</span>
                </li>
              ))}
            </ul>
          )}
          <ul className="key">
            <li style={{ ['--c' as string]: INK.heart }}>moving</li><li style={{ ['--c' as string]: INK.steps }}>steps</li><li style={{ ['--c' as string]: INK.sleep }}>sleep</li>
          </ul>
          <p className="quiet">A full ring is your usual day. A white line means you went past it.</p>
        </div>
      </section>

      <section className="faces" aria-label="Measurements">
        {day.sleep && day.sleepH !== undefined && <SleepFace day={day} note={<span className="stages">{([['deep', '#5b45d6'], ['REM', '#c9b8ff'], ['light', '#9887ef'], ['awake', '#ff9f7a']] as const).map(([k, c]) => <span key={k}><i style={{ background: c }} />{k}</span>)}</span>} />}
        {day.rhr !== undefined && rhr && <GaugeFace name="Resting heart" color={INK.heart} v={day.rhr} {...rhr} usual={usual.rhr} unit="bpm" note={<Versus v={day.rhr} usual={usual.rhr} unit="bpm" flat={0} />} />}
        {day.steps !== undefined && <StepsFace steps={day.steps} usual={usual.steps} note={<Versus v={day.steps} usual={usual.steps} unit="steps" flat={300} />} />}
        <WeekFace week={week} current={day.date} note={weekMin >= 150 ? <><b>Past 150 minutes</b>, the weekly guideline</> : <><b>{Math.round(150 - weekMin)} minutes</b> short of the weekly guideline</>} />
        {day.battery !== undefined && batt && <GaugeFace name="Body Battery" color={INK.battery} v={day.battery} lo={0} hi={100} usual={usual.battery} unit="at its highest" note={<Versus v={day.battery} usual={usual.battery} unit="points" flat={2} />} />}
        {day.stress !== undefined && <GaugeFace name="Stress" color={INK.stress} v={day.stress} lo={0} hi={100} usual={usual.stress} unit="of 100" note={<Versus v={day.stress} usual={usual.stress} unit="points" flat={2} />} />}
      </section>

      <section className="lately">
        <div>
          <h2>{streak > 1 ? `${streak} active days in a row` : 'The last eight weeks'}</h2>
          <p className="quiet">Each pill is a day, each column a week. Darker means longer. Pick one to open it.</p>
          <Pills rows={eight} current={day.date} onPick={(date) => onIndex(rows.findIndex((r) => r.date === date))} />
        </div>
        <ThisWeek rows={rows} index={index} />
      </section>
    </main>
  );
}

function Pills({ rows, current, onPick }: { rows: DayRow[]; current: string; onPick: (date: string) => void }) {
  const lead = (new Date(rows[0].t).getUTCDay() + 6) % 7;
  const level = (m: number) => (m === 0 ? 0 : m < 35 ? 1 : m < 60 ? 2 : m < 100 ? 3 : 4);
  return (
    <div className="pills">
      {DOW.map((n) => <span key={n}>{n.slice(0, 2)}</span>)}
      {Array.from({ length: lead }, (_, i) => <i key={i} />)}
      {rows.map((r) => <button key={r.date} className={`l${level(r.minutes)}`} aria-current={r.date === current ? 'date' : undefined} onClick={() => onPick(r.date)} title={`${new Date(r.t).getUTCDate()} ${MONTHS[new Date(r.t).getUTCMonth()]}: ${r.minutes ? dur(r.minutes * 60) : 'rest'}`} aria-label={`${new Date(r.t).getUTCDate()} ${MONTHS[new Date(r.t).getUTCMonth()]}, ${r.minutes ? dur(r.minutes * 60) : 'rest'}`} />)}
    </div>
  );
}

/** The seven days up to this one, beside the four weeks before them. */
function ThisWeek({ rows, index }: { rows: DayRow[]; index: number }) {
  const now = rows.slice(Math.max(0, index - 6), index + 1), before = rows.slice(Math.max(0, index - 34), Math.max(0, index - 6));
  const avg = (xs: DayRow[], get: (r: DayRow) => number | undefined) => { const v = xs.map(get).filter((x): x is number => x !== undefined); return v.length >= 3 ? v.reduce((a, b) => a + b, 0) / v.length : undefined; };
  const lines: Array<{ name: string; color: string; get: (r: DayRow) => number | undefined; show: (n: number) => string }> = [
    { name: 'Moving a day', color: INK.heart, get: (r) => r.minutes, show: (n) => dur(n * 60) },
    { name: 'Steps a day', color: '#a5bd1f', get: (r) => r.steps, show: (n) => nf(Math.round(n / 10) * 10) },
    { name: 'Sleep a night', color: INK.sleep, get: (r) => r.sleepH, show: hm },
    { name: 'Resting heart rate', color: INK.heart, get: (r) => r.rhr, show: (n) => `${n.toFixed(1)} bpm` },
  ];
  return (
    <div>
      <h2>These seven days</h2>
      <p className="quiet">Next to the four weeks before.</p>
      <ul className="week-lines">
        {lines.map((l) => {
          const a = avg(now, l.get), b = avg(before, l.get);
          if (a === undefined) return null;
          const all = [...now, ...before].map(l.get).filter((x): x is number => x !== undefined), lo = l.name === 'Resting heart rate' ? Math.min(...all) - 1 : 0, hi = Math.max(a, b ?? 0, median(all)) * (lo ? 1.01 : 1.25);
          const pct = (v: number) => `${Math.max(2, Math.min(100, ((v - lo) / (hi - lo)) * 100))}%`;
          return (
            <li key={l.name}>
              <span>{l.name}</span><b>{l.show(a)}</b>
              <div className="track"><i style={{ width: pct(a), background: l.color }} />{b !== undefined && <u style={{ left: pct(b) }} />}</div>
              {b !== undefined && <small>was {l.show(b)}</small>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
