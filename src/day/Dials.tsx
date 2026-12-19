// Circular faces in the manner of a watch: black discs, rings and ticks that
// each carry a real measurement, and one number in the middle.

import { useId, type ReactNode } from 'react';
import { clockOf, hm, SPORT_LABEL } from '../lib/wrap';
import { groupOf, type DayRow, type Group } from '../lib/year';
import { clockAngle, type Usual } from '../lib/day';

export const INK: Record<Group | 'sleep' | 'steps' | 'heart' | 'stress' | 'battery', string> = {
  ride: '#338ced', run: '#e76624', foot: '#00a888', strength: '#c026a0', other: '#8d8d95',
  sleep: '#9887ef', steps: '#d6f24a', heart: '#ff5d62', stress: '#f5b53d', battery: '#54c8f0',
};
const nf = (n: number) => Math.round(n).toLocaleString('en-GB');

const at = (c: number, r: number, deg: number) => { const a = ((deg - 90) * Math.PI) / 180; return [c + r * Math.cos(a), c + r * Math.sin(a)] as const; };
export function arc(c: number, r: number, from: number, to: number): string {
  // A whole turn would start and end on the same point and draw nothing, so it goes round in two halves.
  if (to - from >= 359.5) return `${arc(c, r, from, from + 180)} ${arc(c, r, from + 180, from + 359.4)}`;
  const sweep = Math.max(0.01, to - from);
  const [x0, y0] = at(c, r, from), [x1, y1] = at(c, r, from + sweep);
  return `M${x0.toFixed(2)},${y0.toFixed(2)}A${r},${r} 0 ${sweep > 180 ? 1 : 0} 1 ${x1.toFixed(2)},${y1.toFixed(2)}`;
}
const Arc = ({ c, r, from, to, w, color, round = true, opacity }: { c: number; r: number; from: number; to: number; w: number; color: string; round?: boolean; opacity?: number }) =>
  <path d={arc(c, r, from, to)} fill="none" stroke={color} strokeWidth={w} strokeLinecap={round ? 'round' : 'butt'} opacity={opacity} />;

/** A whole day on one face: the hours round the edge, three rings against your usual inside. */
export function DayDial({ day, usual, hoveredAct, onHoverAct }: { day: DayRow; usual: Usual; hoveredAct?: number | null; onHoverAct?: (i: number | null) => void }) {
  const id = useId(), C = 250;
  const s = day.sleep;
  const a0 = s ? clockAngle(s.start) : 0, sweep = s ? ((s.end - s.start) / 86400000) * 360 : 0;
  const rings: Array<{ color: string; v?: number; of?: number }> = [
    { color: INK.heart, v: day.minutes, of: usual.minutes ?? 45 },
    { color: INK.steps, v: day.steps, of: usual.steps },
    { color: INK.sleep, v: day.sleepH, of: usual.sleepH },
  ];
  const label = [
    s && `asleep ${clockOf((s.start % 86400000) / 60000)} to ${clockOf((s.end % 86400000) / 60000)}`,
    ...day.acts.map((a) => `${SPORT_LABEL[a.sport]} at ${clockOf((a.start % 86400000) / 60000)}`),
  ].filter(Boolean).join(', ');
  return (
    <svg viewBox="0 0 500 500" className="dial-svg" role="img" aria-label={`24-hour dial: ${label || 'nothing recorded'}`}>
      <defs>
        <radialGradient id={`${id}f`} cx="50%" cy="38%" r="70%"><stop offset="0" stopColor="#1b1b20" /><stop offset="1" stopColor="#060607" /></radialGradient>
        <radialGradient id={`${id}b`} cx="50%" cy="50%" r="50%"><stop offset="0.5" stopColor="#ff5a1f" stopOpacity="0" /><stop offset="1" stopColor="#ff5a1f" stopOpacity="0.3" /></radialGradient>
        <filter id={`${id}g`} x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" /><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0.9 0 0 0 -0.32" /><feComposite in2="SourceGraphic" operator="in" /></filter>
        <filter id={`${id}l`} x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="5" /></filter>
        {s && sweep > 60 && <path id={`${id}s`} d={arc(C, 180.5, a0 + 5, a0 + sweep)} />}
      </defs>
      <circle cx={C} cy={C} r="249" fill={`url(#${id}f)`} />
      <circle cx={C} cy={C} r="249" fill={`url(#${id}b)`} />
      <circle cx={C} cy={C} r="249" fill="#fff" filter={`url(#${id}g)`} opacity="0.3" />
      {Array.from({ length: 96 }, (_, i) => {
        const hour = i % 4 === 0, deg = i * 3.75, [x0, y0] = at(C, 241, deg), [x1, y1] = at(C, hour ? 229 : 235, deg);
        return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke="#fff" strokeOpacity={hour ? 0.75 : 0.25} strokeWidth={hour ? 2 : 1} />;
      })}
      {Array.from({ length: 8 }, (_, i) => { const [x, y] = at(C, 213, i * 45); return <text key={i} x={x} y={y} className={i % 2 ? 'hr' : 'hr main'} textAnchor="middle" dominantBaseline="central">{String(i * 3).padStart(2, '0')}</text>; })}
      <circle cx={C} cy={C} r="185" fill="none" stroke="#fff" strokeOpacity="0.07" strokeWidth="24" />
      {s && <Arc c={C} r={185} from={a0} to={a0 + sweep} w={24} color={INK.sleep} />}
      {s && sweep > 60 && <text className="on-arc"><textPath href={`#${id}s`}>asleep {hm(day.sleepH ?? 0)}</textPath></text>}
      {day.acts.map((a, idx) => {
        const g = groupOf(a.sport), from = clockAngle(a.start), hot = hoveredAct === idx;
        return (
          <path
            key={`${a.start}${a.sport}`}
            d={arc(C, 185, from, from + Math.max(2, (a.durationS / 86400) * 360))}
            fill="none"
            stroke={INK[g]}
            strokeWidth={hot ? 29 : 24}
            strokeLinecap="round"
            opacity={hoveredAct != null && !hot ? 0.45 : 1}
            className="act-arc"
            onPointerEnter={() => onHoverAct?.(idx)}
            onPointerLeave={() => onHoverAct?.(null)}
          />
        );
      })}
      {rings.map((r, i) => {
        const R = 152 - i * 19, share = r.v && r.of ? r.v / r.of : 0, clamped = Math.min(1, share), extra = Math.max(0, Math.min(0.99, share - 1));
        return (
          <g key={r.color}>
            <circle cx={C} cy={C} r={R} fill="none" stroke={r.color} strokeOpacity="0.18" strokeWidth="13" />
            <circle cx={C} cy={C} r={R} fill="none" stroke={r.color} strokeWidth="13" strokeLinecap="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - clamped} opacity={clamped > 0.01 ? 1 : 0} transform={`rotate(-90 ${C} ${C})`} className="ring-arc" />
            <g className="ring-tip" style={{ transform: `rotate(${clamped * 360}deg)`, opacity: clamped > 0.01 ? 1 : 0 }}>
              <circle cx={C} cy={C - R} r="9" fill={r.color} filter={`url(#${id}l)`} />
              <circle cx={C} cy={C - R} r="3.6" fill="#fff" />
            </g>
            <circle cx={C} cy={C} r={R} fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - extra} opacity={extra > 0.02 ? 0.85 : 0} transform={`rotate(-90 ${C} ${C})`} className="ring-arc" />
          </g>
        );
      })}
      <text x={C} y={C + 12} className="mid" textAnchor="middle">{day.minutes ? (day.minutes >= 60 ? hm(day.minutes / 60).replace('h 0', 'h ').replace(/h /, ':').replace('m', '').replace(/:(\d)$/, ':0$1') : Math.round(day.minutes)) : 'Rest'}</text>
      <text x={C} y={C + 36} className="mid-sub" textAnchor="middle">{day.minutes ? (day.minutes >= 60 ? 'hours moving' : 'minutes moving') : 'day'}</text>
      {day.rhr && <text x={C} y={C + 64} className="mid-heart" textAnchor="middle">♥ {Math.round(day.rhr)}</text>}
    </svg>
  );
}

function Face({ name, color, value, unit, note, children }: { name: string; color: string; value: string; unit?: string; note: ReactNode; children: ReactNode }) {
  return (
    <figure className="face">
      <svg viewBox="0 0 220 220" className="dial-svg" role="img" aria-label={`${name}: ${value} ${unit ?? ''}`}>
        <circle cx="110" cy="110" r="110" fill="#0a0a0c" />
        {children}
        <text x="110" y="76" className="f-name" fill={color} textAnchor="middle">{name}</text>
        <text x="110" y="127" className={`f-val${value.length > 5 ? ' long' : ''}`} textAnchor="middle">{value}</text>
        {unit && <text x="110" y="149" className="f-unit" textAnchor="middle">{unit}</text>}
      </svg>
      <figcaption>{note}</figcaption>
    </figure>
  );
}

export function SleepFace({ day, note }: { day: DayRow; note: ReactNode }) {
  const s = day.sleep!, parts: Array<[string, number]> = [['#5b45d6', s.deepS ?? 0], ['#c9b8ff', s.remS ?? 0], ['#9887ef', s.lightS ?? 0], ['#ff9f7a', s.awakeS ?? 0]];
  const total = parts.reduce((a, [, v]) => a + v, 0);
  let d = 0;
  return (
    <Face name="Sleep" color={INK.sleep} value={hm(day.sleepH!).replace('h ', ':').replace('m', '')} unit={`${clockOf((s.start % 86400000) / 60000)} – ${clockOf((s.end % 86400000) / 60000)}`} note={note}>
      {total > 0 ? parts.filter(([, v]) => v > 0).map(([color, v]) => { const from = d, sw = (v / total) * 360; d += sw; return <Arc key={color} c={110} r={93} from={from + 1.5} to={from + sw - 1.5} w={17} color={color} round={false} />; })
        : <circle cx="110" cy="110" r="93" fill="none" stroke={INK.sleep} strokeWidth="17" />}
    </Face>
  );
}

/** A three-quarter gauge with your own lowest and highest of the year at its ends. */
export function GaugeFace({ name, color, v, lo, hi, usual, unit, note }: { name: string; color: string; v: number; lo: number; hi: number; usual?: number; unit: string; note: ReactNode }) {
  const norm = Math.max(0, Math.min(1, (v - lo) / Math.max(1, hi - lo)));
  const pos = (x: number) => -130 + Math.max(0, Math.min(1, (x - lo) / Math.max(1, hi - lo))) * 260;
  const [l, ly] = at(110, 93, -130), [h, hy] = at(110, 93, 130);
  const track = arc(110, 93, -130, 130);
  return (
    <Face name={name} color={color} value={String(Math.round(v))} unit={unit} note={note}>
      <path d={track} fill="none" stroke={color} strokeWidth="13" strokeLinecap="round" opacity={0.22} />
      <path d={track} fill="none" stroke={color} strokeWidth="13" strokeLinecap="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - norm} className="ring-arc" />
      {usual !== undefined && (
        <g className="gauge-tip" style={{ transform: `rotate(${pos(usual)}deg)` }}>
          <line x1="110" y1="30" x2="110" y2="38" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
      <g className="gauge-tip" style={{ transform: `rotate(${pos(v)}deg)` }}>
        <circle cx="110" cy="17" r="9.5" fill="#fff" stroke="#0a0a0c" strokeWidth="3" />
      </g>
      <text x={l + 8} y={ly + 22} className="f-end" textAnchor="middle">{Math.round(lo)}</text>
      <text x={h - 8} y={hy + 22} className="f-end" textAnchor="middle">{Math.round(hi)}</text>
    </Face>
  );
}

/** Sixty ticks; the lit ones are your steps as a share of your usual day. */
export function StepsFace({ steps, usual, note }: { steps: number; usual?: number; note: ReactNode }) {
  const lit = Math.round(Math.min(1, steps / (usual ?? 10000)) * 60);
  return (
    <Face name="Steps" color={INK.steps} value={nf(steps)} unit={usual ? `usually ${nf(usual)}` : undefined} note={note}>
      {Array.from({ length: 60 }, (_, i) => { const [x0, y0] = at(110, 102, i * 6), [x1, y1] = at(110, 84, i * 6); return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke={i < lit ? INK.steps : '#fff'} strokeOpacity={i < lit ? 1 : 0.14} strokeWidth="4" strokeLinecap="round" className="step-tick" style={{ transitionDelay: `${i * 3}ms` }} />; })}
    </Face>
  );
}

/** The week as seven petals, Monday at the top, each as long as that day's movement. */
export function WeekFace({ week, current, note }: { week: Array<DayRow | undefined>; current: string; note: ReactNode }) {
  const most = Math.max(60, ...week.map((d) => d?.minutes ?? 0)), total = week.reduce((a, d) => a + (d?.minutes ?? 0), 0);
  return (
    <Face name="Week" color={INK.run} value={total >= 60 ? hm(total / 60).replace('h ', ':').replace('m', '') : String(Math.round(total))} unit={total >= 60 ? 'hours moving' : 'minutes'} note={note}>
      {week.map((d, i) => {
        const a = (i * 360) / 7, [x, y] = at(110, 99, a), n = Math.max(0, Math.round(((d?.minutes ?? 0) / most) * 4));
        return (
          <g key={i}>
            {Array.from({ length: 4 }, (_, k) => <Arc key={k} c={110} r={66 + k * 7} from={a - 20} to={a + 20} w={4} color={k < n || (k === 0 && (d?.minutes ?? 0) > 0) ? INK.run : '#ffffff'} opacity={k < n || (k === 0 && (d?.minutes ?? 0) > 0) ? 1 : 0.12} />)}
            <text x={x} y={y} textAnchor="middle" dominantBaseline="central" className={`f-day${d?.date === current ? ' now' : ''}`}>{'MTWTFSS'[i]}</text>
          </g>
        );
      })}
    </Face>
  );
}

/** Small enough for a row of days: how much you moved, and whether you slept your usual. */
export function MiniDial({ day, usual }: { day: DayRow; usual: Usual }) {
  const move = Math.min(1, day.minutes / (usual.minutes ?? 45)), sleep = Math.min(1, (day.sleepH ?? 0) / (usual.sleepH ?? 7));
  const g = [...day.acts].sort((a, b) => b.durationS - a.durationS)[0];
  return (
    <svg viewBox="0 0 48 48" aria-hidden>
      <circle cx="24" cy="24" r="24" fill="#0a0a0c" />
      <circle cx="24" cy="24" r="19" fill="none" stroke="#fff" strokeOpacity="0.13" strokeWidth="4" />
      <circle cx="24" cy="24" r="13" fill="none" stroke="#fff" strokeOpacity="0.13" strokeWidth="3" />
      {move > 0.02 && g && <Arc c={24} r={19} from={0} to={move * 360} w={4} color={INK[groupOf(g.sport)]} />}
      {sleep > 0.02 && <Arc c={24} r={13} from={0} to={sleep * 360} w={3} color={INK.sleep} />}
    </svg>
  );
}
