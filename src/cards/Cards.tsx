import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Sport } from '../lib/types';
import {
  adviceFor, clockOf, dateLabel, distanceFacts, DOW, FOODS, hm, MONTHS, pace,
  SPORT_COLOR, SPORT_LABEL, type Wrap,
} from '../lib/wrap';

export type CardProps = { w: Wrap; live: boolean };

const fmt = (n: number, d = 0) => (Number.isFinite(n) ? n.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d }) : '–');

/** Counts up to a number when the card comes on screen. */
function useCount(target: number, live: boolean, ms = 1100) {
  const [v, setV] = useState(live ? 0 : target);
  useEffect(() => {
    if (!live) { setV(target); return; }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setV(target * (1 - (1 - k) ** 3));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, live, ms]);
  return v;
}

function Count({ to, live, d = 0 }: { to: number; live: boolean; d?: number }) {
  return <>{fmt(useCount(to, live), d)}</>;
}

function Frame({ kind, w, children, dark }: { kind: string; w: Wrap; children: ReactNode; dark?: boolean }) {
  return (
    <div className={`card c-${kind}${dark ? ' dark' : ''}`}>
      <div className="grain" aria-hidden />
      {children}
      <footer className="wm">
        <span className="wm-mark"><i />splits</span>
        <span>{w.sample ? 'sample data' : w.period.label} · made on-device</span>
      </footer>
    </div>
  );
}

const Eyebrow = ({ children }: { children: ReactNode }) => <p className="eyebrow">{children}</p>;

// ---------------------------------------------------------------------------

export function Cover({ w, live }: CardProps) {
  const title = w.period.key === 'last12' ? 'Your last twelve months' : `Your ${w.period.label}`;
  return (
    <Frame kind="cover" w={w} dark>
      <div className="cover-blob" aria-hidden><i /><i /><i /></div>
      <Eyebrow>splits / {w.period.label.toLowerCase()}</Eyebrow>
      <div className="cover-title">
        <em>{title},</em>
        <strong>in motion.</strong>
      </div>
      <div className="cover-stats">
        <div><b><Count to={w.count} live={live} /></b><span>sessions</span></div>
        <div><b><Count to={w.hours} live={live} /></b><span>hours</span></div>
        <div><b><Count to={w.km} live={live} /></b><span>km</span></div>
      </div>
    </Frame>
  );
}

export function Hours({ w, live }: CardProps) {
  const days = w.hours / 24;
  const max = Math.max(...w.weekly, 1);
  return (
    <Frame kind="hours" w={w}>
      <Eyebrow>time in motion</Eyebrow>
      <div className="mega"><Count to={w.hours} live={live} /><small>hours</small></div>
      <p className="serif">That's <b>{fmt(days, 1)} whole days</b> spent moving, about {fmt(w.minutesPerWeek)} minutes a week.</p>
      <div className="weekbars">
        {w.weekly.map((m, i) => <i key={i} style={{ height: `${(m / max) * 100}%`, animationDelay: `${i * 12}ms` }} />)}
      </div>
      <div className="axis"><span>{MONTHS[new Date(w.period.from).getUTCMonth()].slice(0, 3)}</span><span>weekly minutes</span><span>{MONTHS[(new Date(w.period.from).getUTCMonth() + 11) % 12].slice(0, 3)}</span></div>
      <div className="pill-row"><span className="pill">Biggest month · <b>{MONTHS[w.bestMonth]}</b> · {fmt(w.months[w.bestMonth])} h</span></div>
    </Frame>
  );
}

export function Distance({ w, live }: CardProps) {
  const facts = distanceFacts(w.km);
  return (
    <Frame kind="dist" w={w}>
      <Eyebrow>distance covered</Eyebrow>
      <div className="mega"><Count to={w.km} live={live} /><small>km</small></div>
      <svg className="route" viewBox="0 0 300 80" aria-hidden>
        <path d="M4 60 C40 10, 70 70, 110 40 S170 0, 200 40 S260 78, 296 18" />
        <circle cx="4" cy="60" r="5" /><circle cx="296" cy="18" r="5" />
      </svg>
      <p className="lead">That's the same as</p>
      <ul className="facts">
        {facts.map((f) => (
          <li key={f.unit}><b>{fmt(f.n, f.n < 10 ? 1 : 0)}</b><span>{f.unit}</span></li>
        ))}
      </ul>
    </Frame>
  );
}

export function Food({ w, live }: CardProps) {
  const burger = FOODS[1], pizza = FOODS[0], donut = FOODS[2];
  const burgers = w.kcal / burger.kcal;
  const per = Math.max(1, Math.ceil(burgers / 60));
  const cells = Math.min(60, Math.round(burgers / per));
  return (
    <Frame kind="food" w={w}>
      <Eyebrow>energy</Eyebrow>
      <p className="lead">You burned</p>
      <div className="mega red"><Count to={w.kcal} live={live} /><small>kcal</small></div>
      <p className="lead">In food language, that's about</p>
      <div className="emoji-grid">
        {Array.from({ length: cells }, (_, i) => <span key={i} style={{ animationDelay: `${i * 18}ms` }}>{burger.emoji}</span>)}
      </div>
      <p className="small">{fmt(burgers)} burgers{per > 1 ? ` (each one here is ${per})` : ''}, or {fmt(w.kcal / pizza.kcal)} {pizza.emoji} slices, or {fmt(w.kcal / donut.kcal)} {donut.emoji}.</p>
      <p className="fine">Calories as your watch estimated them, during recorded activities.</p>
    </Frame>
  );
}

/** Circles sized by time, nudged apart until none overlap. */
function pack(items: { r: number }[], width: number, height: number) {
  const pts = items.map((it, i) => {
    const a = i * 2.399963; // golden angle
    const d = 18 * Math.sqrt(i);
    return { x: width / 2 + Math.cos(a) * d, y: height / 2 + Math.sin(a) * d, r: it.r };
  });
  for (let iter = 0; iter < 400; iter++) {
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      p.x += (width / 2 - p.x) * 0.02;
      p.y += (height / 2 - p.y) * 0.02;
      for (let j = i + 1; j < pts.length; j++) {
        const q = pts[j];
        const dx = q.x - p.x, dy = q.y - p.y;
        const dist = Math.hypot(dx, dy) || 0.01, min = p.r + q.r + 4;
        if (dist < min) {
          const push = (min - dist) / 2, ux = dx / dist, uy = dy / dist;
          p.x -= ux * push; p.y -= uy * push; q.x += ux * push; q.y += uy * push;
        }
      }
      p.x = Math.max(p.r, Math.min(width - p.r, p.x));
      p.y = Math.max(p.r, Math.min(height - p.r, p.y));
    }
  }
  return pts;
}

export function Sports({ w }: CardProps) {
  const top = w.sports.slice(0, 7);
  const total = w.hours || 1;
  const area = 300 * 300 * 0.5;
  const pts = useMemo(() => pack(top.map((s) => ({ r: Math.max(16, Math.sqrt((s.hours / total) * area / Math.PI)) })), 304, 330), [top, total, area]);
  const lead = top[0];
  return (
    <Frame kind="sports" w={w}>
      <Eyebrow>your mix</Eyebrow>
      <h2 className="h2">{lead ? <>{SPORT_LABEL[lead.sport]} took <em>{Math.round((lead.hours / total) * 100)}%</em> of your time.</> : 'No sessions yet.'}</h2>
      <div className="bubbles">
        {top.map((s, i) => {
          const p = pts[i];
          return (
            <div key={s.sport} className="bubble" style={{
              left: p.x - p.r, top: p.y - p.r, width: p.r * 2, height: p.r * 2,
              background: SPORT_COLOR[s.sport], animationDelay: `${i * 90}ms, ${i * 400}ms`,
            }}>
              {p.r > 30 && <><b>{fmt(s.hours)}h</b><span>{SPORT_LABEL[s.sport]}</span></>}
            </div>
          );
        })}
      </div>
      <div className="legend">
        {top.filter((_, i) => pts[i].r <= 30).map((s) => <span key={s.sport}><i style={{ background: SPORT_COLOR[s.sport] }} />{SPORT_LABEL[s.sport]} {fmt(s.hours)}h</span>)}
      </div>
    </Frame>
  );
}

export function Clock({ w }: CardProps) {
  const max = Math.max(...w.hourCount, 1);
  const peak = w.hourCount.indexOf(max);
  const R0 = 92, R1 = 140;
  return (
    <Frame kind="clock" w={w} dark>
      <Eyebrow>when you move</Eyebrow>
      <div className="dial">
        <svg viewBox="-150 -150 300 300">
          <circle r="146" className="dial-ring" />
          <circle r={R0 - 8} className="dial-face" />
          {w.hourCount.map((c, h) => {
            const a = (h / 24) * Math.PI * 2 - Math.PI / 2 + Math.PI / 24;
            const len = R0 + (R1 - R0) * (c / max);
            return (
              <line key={h} className="dial-bar" style={{ opacity: c ? 1 : 0.18, animationDelay: `${h * 25}ms` }}
                x1={Math.cos(a) * R0} y1={Math.sin(a) * R0} x2={Math.cos(a) * Math.max(R0 + 3, len)} y2={Math.sin(a) * Math.max(R0 + 3, len)} />
            );
          })}
          {[0, 6, 12, 18].map((h) => {
            const a = (h / 24) * Math.PI * 2 - Math.PI / 2;
            return <g key={h} transform={`translate(${Math.cos(a) * (R0 - 22)},${Math.sin(a) * (R0 - 22)})`}><text className="dial-num">{String(h).padStart(2, '0')}</text></g>;
          })}
        </svg>
        <div className="dial-center">
          <span>peak</span>
          <b>{String(peak).padStart(2, '0')}:00</b>
        </div>
      </div>
      <h2 className="h2 light">{w.tod.label}</h2>
      <p className="serif light">{w.tod.blurb} {Math.round(w.tod.share * 100)}% of your sessions fall in that window.</p>
    </Frame>
  );
}

export function Streak({ w, live }: CardProps) {
  const byMonth: Array<Array<{ date: string; minutes: number }>> = [];
  for (const c of w.calendar) {
    const m = (+c.date.slice(0, 4) - new Date(w.period.from).getUTCFullYear()) * 12 + +c.date.slice(5, 7) - 1 - new Date(w.period.from).getUTCMonth();
    (byMonth[m] ??= []).push(c);
  }
  const level = (m: number) => (m <= 0 ? 0 : m < 30 ? 1 : m < 60 ? 2 : m < 100 ? 3 : 4);
  return (
    <Frame kind="streak" w={w}>
      <Eyebrow>consistency</Eyebrow>
      <div className="streak-head">
        <svg viewBox="0 0 24 24" className="flame" aria-hidden><path d="M12 2c1 4 6 6 6 12a6 6 0 1 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-9Z" /></svg>
        <div className="mega"><Count to={w.streak.length} live={live} /><small>days in a row</small></div>
      </div>
      <p className="serif">Your longest streak ran from <b>{dateLabel(w.streak.from)}</b> to <b>{dateLabel(w.streak.to)}</b>.</p>
      <div className="months">
        {byMonth.map((days, m) => (
          <div key={m} className="month-row">
            <span>{MONTHS[(new Date(w.period.from).getUTCMonth() + m) % 12][0]}</span>
            <div>{days.map((d) => <i key={d.date} className={`l${level(d.minutes)}`} />)}</div>
          </div>
        ))}
      </div>
      <div className="duo">
        <div><span>active days</span><b>{w.activeDays}<small>/{w.calendar.length}</small></b></div>
        <div><span>favourite day</span><b>{DOW[w.bestDow]}</b></div>
      </div>
    </Frame>
  );
}

export function Epic({ w }: CardProps) {
  const a = w.longest;
  if (!a) return null;
  return (
    <Frame kind="epic" w={w} dark>
      <Eyebrow>your longest session</Eyebrow>
      <p className="lead light">{SPORT_LABEL[a.sport]} · {dateLabel(a.start)}</p>
      <div className="mega light">{hm(a.durationS / 3600).replace(' ', '\u2009')}</div>
      <div className="glass-grid">
        {a.distanceM > 0 && <div><span>distance</span><b>{fmt(a.distanceM / 1000, 1)}<small>km</small></b></div>}
        {a.avgHr && <div><span>avg heart</span><b>{a.avgHr}<small>bpm</small></b></div>}
        {a.ascentM ? <div><span>climb</span><b>{fmt(a.ascentM)}<small>m</small></b></div> : null}
        {a.kcal && <div><span>energy</span><b>{fmt(a.kcal)}<small>kcal</small></b></div>}
      </div>
      {w.fastest && (
        <div className="glass-pill">
          <span>⚡ quickest run</span>
          <b>{pace(w.fastest.durationS / (w.fastest.distanceM / 1000))}</b>
          <span>over {fmt(w.fastest.distanceM / 1000, 1)} km, {dateLabel(w.fastest.start)}</span>
        </div>
      )}
    </Frame>
  );
}

export function Climb({ w, live }: CardProps) {
  const everest = 8849;
  const n = w.ascent / everest;
  const full = Math.floor(n), part = n - full;
  const peaks = Math.min(6, full + (part > 0.05 ? 1 : 0));
  return (
    <Frame kind="climb" w={w} dark>
      <Eyebrow>elevation gained</Eyebrow>
      <div className="mega light"><Count to={w.ascent} live={live} /><small>m</small></div>
      <p className="serif light">That's <b>{fmt(n, 1)} times</b> the height of Everest, from sea level.</p>
      <svg className="peaks" viewBox="0 0 300 150" aria-hidden>
        {Array.from({ length: peaks }, (_, i) => {
          const wdt = 300 / peaks, x = i * wdt, fill = i < full ? 1 : part;
          return (
            <g key={i} style={{ animationDelay: `${i * 120}ms` }}>
              <path className="peak-bg" d={`M${x} 150 L${x + wdt / 2} 10 L${x + wdt} 150Z`} />
              <clipPath id={`pk${i}`}><rect x={x} y={150 - 140 * fill} width={wdt} height={150} /></clipPath>
              <path className="peak" clipPath={`url(#pk${i})`} d={`M${x} 150 L${x + wdt / 2} 10 L${x + wdt} 150Z`} />
              <path className="snow" d={`M${x + wdt / 2 - 12} 34 L${x + wdt / 2} 10 L${x + wdt / 2 + 12} 34 L${x + wdt / 2 + 4} 30 L${x + wdt / 2 - 3} 36Z`} />
            </g>
          );
        })}
      </svg>
      <p className="small light">Or {fmt(w.ascent / 828)} trips up the Burj Khalifa.</p>
    </Frame>
  );
}

export function Heart({ w, live }: CardProps) {
  const h = w.heart;
  const millions = h.beats / 1e6;
  const rhrDrop = h.rhrFirst - h.rhrLast;
  const pos = h.max ? Math.min(0.96, Math.max(0.04, (h.avg - 60) / (h.max - 60))) : 0.5;
  return (
    <Frame kind="heart" w={w} dark>
      <Eyebrow>heart</Eyebrow>
      <div className="mega light"><Count to={millions} live={live} d={1} /><small>million beats</small></div>
      <p className="serif light">That's how many times your heart beat during workouts.</p>
      <div className="zone">
        <div className="zone-bar"><i style={{ left: `${pos * 100}%` }} /></div>
        <div className="zone-axis"><span>easy</span><span>avg {Math.round(h.avg)} bpm</span><span>peak {h.max}</span></div>
      </div>
      {h.rhrDays >= 60 && Number.isFinite(rhrDrop) && (
        <div className="rhr">
          <span>resting heart rate</span>
          <div><b>{Math.round(h.rhrFirst)}</b><em>{rhrDrop >= 0 ? '↘' : '↗'}</em><b>{Math.round(h.rhrLast)}</b><small>bpm</small></div>
          <p>{rhrDrop >= 1 ? 'From the first month to the last. A falling resting rate usually goes with rising fitness.' : rhrDrop <= -1 ? 'Up from the first month to the last. Illness, stress, heat and short sleep all push it up.' : 'Steady from the first month to the last.'}</p>
        </div>
      )}
    </Frame>
  );
}

export function SleepCard({ w, live }: CardProps) {
  const s = w.sleep;
  const nights = s.recent;
  const maxH = Math.max(9, ...nights.map((n) => (n.s.end - n.s.start) / 3600000));
  return (
    <Frame kind="sleep" w={w} dark>
      <Eyebrow>sleep</Eyebrow>
      <div className="mega light"><Count to={Math.floor(s.avg)} live={live} /><small>h</small>{String(Math.round((s.avg % 1) * 60)).padStart(2, '0')}<small>m</small></div>
      <p className="serif light">asleep on an average night. Lights out around <b>{clockOf(s.bed)}</b>, up at <b>{clockOf(s.wake)}</b>.</p>
      <div className="nights">
        {nights.map(({ s: n }, i) => {
          const tot = (n.end - n.start) / 1000;
          const parts: Array<[string, number]> = [['awake', n.awakeS ?? 0], ['rem', n.remS ?? 0], ['light', n.lightS ?? tot], ['deep', n.deepS ?? 0]];
          return (
            <div key={i} className="night" style={{ height: `${(tot / 3600 / maxH) * 100}%`, animationDelay: `${i * 40}ms` }}>
              {parts.map(([k, v]) => <i key={k} className={k} style={{ flexGrow: v }} />)}
            </div>
          );
        })}
      </div>
      <div className="stage-legend"><span><i className="deep" />deep {hm(s.deep)}</span><span><i className="rem" />REM {hm(s.rem)}</span><span><i className="light" />light</span><span><i className="awake" />awake</span></div>
      <div className="duo light">
        <div><span>nights of 7h+</span><b>{s.sevenPlus}<small>/{s.nights}</small></b></div>
        {Number.isFinite(s.score) && <div><span>avg sleep score</span><b>{Math.round(s.score)}</b></div>}
      </div>
    </Frame>
  );
}

export function Steps({ w, live }: CardProps) {
  const st = w.steps;
  return (
    <Frame kind="steps" w={w}>
      <Eyebrow>steps</Eyebrow>
      <div className="mega"><Count to={st.total} live={live} /></div>
      <p className="serif">steps, roughly <b>{fmt(st.total * 0.75 / 1000)} km</b> on foot. That's {fmt(st.avg)} a day.</p>
      <MonthlySteps w={w} />
      <div className="duo">
        <div><span>days over 10k</span><b>{st.tenK}<small>/{st.days}</small></b></div>
        {st.best && <div><span>biggest day</span><b>{fmt(st.best.steps ?? 0)}</b><small>{dateLabel(st.best.date)}</small></div>}
      </div>
    </Frame>
  );
}

function MonthlySteps({ w }: { w: Wrap }) {
  const base = new Date(w.period.from).getUTCMonth();
  const max = Math.max(...w.stepMonths, 1);
  return (
    <div className="stepbars">
      {w.stepMonths.map((_, i) => {
        const m = (base + i) % 12;
        return <div key={i} style={{ ['--h' as string]: `${(w.stepMonths[m] / max) * 100}%`, animationDelay: `${i * 50}ms` }}><i /><span>{MONTHS[m][0]}</span></div>;
      })}
    </div>
  );
}

export function Patterns({ w }: CardProps) {
  return (
    <Frame kind="patterns" w={w}>
      <Eyebrow>what your data noticed</Eyebrow>
      <ol className="patterns">
        {w.patterns.slice(0, 3).map((p, i) => (
          <li key={i} style={{ animationDelay: `${i * 150}ms` }}>
            <h3>{p.title}</h3>
            <p>{p.detail}</p>
            <span>{p.n}</span>
          </li>
        ))}
      </ol>
      <p className="fine">Patterns, not proof: these things went together in your data, which doesn't mean one caused the other.</p>
    </Frame>
  );
}

export function Advice({ w }: CardProps) {
  const items = adviceFor(w);
  return (
    <Frame kind="advice" w={w}>
      <Eyebrow>for the year ahead</Eyebrow>
      <ul className="advice">
        {items.map((a, i) => (
          <li key={i} style={{ animationDelay: `${i * 150}ms` }}>
            <b>{String(i + 1).padStart(2, '0')}</b>
            <div>
              <h3>{a.title}</h3>
              <p>{a.detail}</p>
              <span>{a.basis}</span>
            </div>
          </li>
        ))}
      </ul>
      <p className="fine">General guidance, not medical advice.</p>
    </Frame>
  );
}

const NOUN: Record<Sport, string> = { run: 'Runner', ride: 'Rider', walk: 'Wanderer', hike: 'Trailblazer', swim: 'Swimmer', strength: 'Lifter', yoga: 'Flow-seeker', other: 'Mover' };
const ADJ: Record<string, string> = { dawn: 'Dawn', midday: 'Lunchtime', evening: 'Golden-hour', night: 'Midnight' };

export function personaOf(w: Wrap) {
  const sport = w.sports[0]?.sport ?? 'other';
  const name = `${ADJ[w.tod.key]} ${NOUN[sport]}`;
  const traits: string[] = [];
  if (w.activeDays / Math.max(1, w.calendar.length) > 0.6) traits.push('Consistent');
  if (w.sports.length >= 5) traits.push('Explorer');
  if ((w.longest?.durationS ?? 0) > 2 * 3600) traits.push('Long-hauler');
  if (w.ascent > 10000) traits.push('Climber');
  if (w.streak.length >= 14) traits.push('Streaker');
  if (w.sleep.avg >= 7.25) traits.push('Well-rested');
  if (w.minutesPerWeek >= 300) traits.push('High-volume');
  return { name, sport, traits: traits.slice(0, 4) };
}

export function Persona({ w }: CardProps) {
  const p = personaOf(w);
  const c = SPORT_COLOR[p.sport];
  return (
    <Frame kind="persona" w={w}>
      <Eyebrow>your {w.period.key === 'last12' ? 'year' : w.period.label} type</Eyebrow>
      <div className="persona-blob" style={{ ['--c' as string]: c }}>
        <div className="blob a" /><div className="blob b" /><div className="blob c" />
        <span className="persona-emoji">{EMOJI[p.sport]}</span>
      </div>
      <p className="lead">You are</p>
      <h2 className="persona-name">{p.name.split(' ')[0]}<br /><em>{p.name.split(' ').slice(1).join(' ')}</em></h2>
      <div className="traits">{p.traits.map((t) => <span key={t}>{t}</span>)}</div>
    </Frame>
  );
}

const EMOJI: Record<Sport, string> = { run: '🏃', ride: '🚴', walk: '🚶', hike: '🥾', swim: '🏊', strength: '🏋️', yoga: '🧘', other: '✨' };

export function Summary({ w }: CardProps) {
  const p = personaOf(w);
  return (
    <Frame kind="summary" w={w}>
      <Eyebrow>{w.period.key === 'last12' ? 'the last 12 months' : w.period.label}, wrapped</Eyebrow>
      <h2 className="h2">{p.name}</h2>
      <div className="tiles">
        <div className="t big"><span>hours</span><b>{fmt(w.hours)}</b></div>
        <div className="t"><span>km</span><b>{fmt(w.km)}</b></div>
        <div className="t"><span>sessions</span><b>{w.count}</b></div>
        <div className="t"><span>streak</span><b>{w.streak.length}<small>d</small></b></div>
        {w.sports[0] && <div className="t wide" style={{ background: SPORT_COLOR[w.sports[0].sport] }}><span>top sport</span><b>{SPORT_LABEL[w.sports[0].sport]}</b></div>}
        {w.sleep.nights > 0 && <div className="t"><span>sleep</span><b>{hm(w.sleep.avg).replace(/m$/, '')}</b></div>}
        {w.steps.days > 0 && <div className="t"><span>steps/day</span><b>{fmt(w.steps.avg / 1000, 1)}<small>k</small></b></div>}
        <div className="t"><span>climbed</span><b>{fmt(w.ascent / 1000, 1)}<small>km</small></b></div>
      </div>
    </Frame>
  );
}

// ---------------------------------------------------------------------------

export type CardDef = { id: string; label: string; tint: string; C: (p: CardProps) => ReactNode; when: (w: Wrap) => boolean };

export const CARDS: CardDef[] = [
  { id: 'cover', label: 'Cover', tint: '#3a1d6e', C: Cover, when: (w) => w.count > 0 },
  { id: 'hours', label: 'Time', tint: '#c9bfa8', C: Hours, when: (w) => w.count > 0 },
  { id: 'distance', label: 'Distance', tint: '#a8c23a', C: Distance, when: (w) => w.km > 1 },
  { id: 'sports', label: 'Your mix', tint: '#c7c3b8', C: Sports, when: (w) => w.sports.length > 0 },
  { id: 'clock', label: 'When', tint: '#2a1a10', C: Clock, when: (w) => w.count >= 5 },
  { id: 'streak', label: 'Streak', tint: '#9fd6a8', C: Streak, when: (w) => w.activeDays > 1 },
  { id: 'food', label: 'Energy', tint: '#f2a3b8', C: Food, when: (w) => w.kcal > 500 },
  { id: 'epic', label: 'Longest', tint: '#d9461c', C: Epic, when: (w) => !!w.longest },
  { id: 'climb', label: 'Climb', tint: '#2d3b52', C: Climb, when: (w) => w.ascent > 300 },
  { id: 'heart', label: 'Heart', tint: '#3a0d14', C: Heart, when: (w) => w.heart.beats > 0 },
  { id: 'sleep', label: 'Sleep', tint: '#2a1f66', C: SleepCard, when: (w) => w.sleep.nights >= 7 },
  { id: 'steps', label: 'Steps', tint: '#e0b520', C: Steps, when: (w) => w.steps.days >= 7 },
  { id: 'patterns', label: 'Patterns', tint: '#b8a8e0', C: Patterns, when: (w) => w.patterns.length > 0 },
  { id: 'advice', label: 'Next year', tint: '#9fd0b8', C: Advice, when: (w) => w.count > 0 },
  { id: 'persona', label: 'Your type', tint: '#e6d2b8', C: Persona, when: (w) => w.count > 0 },
  { id: 'summary', label: 'Summary', tint: '#d6d6d6', C: Summary, when: (w) => w.count > 0 },
];
