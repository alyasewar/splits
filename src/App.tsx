import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { readFiles } from './lib/ingest';
import { sampleYear } from './lib/sample';
import { periodsFor, wrap, type Period } from './lib/wrap';
import { joinRoutes, parseRoute } from './lib/gpx';
import { allDays } from './lib/day';
import type { Dataset, Route } from './lib/types';
import { Year } from './year/Year';
import { Day } from './day/Day';
import { findings } from './lib/insight';
import { dayRows } from './lib/year';
import { PosterView } from './share/image';
import { FACES, FORMATS, POSTERS, type Face, type LayoutId, type Look, type Poster, type Source } from './share/posters';
import { SCHEMES } from './share/shader';
import { Share } from './share/Share';

/** The routes of a period, longest first. Ones without a date belong to every period. */
const routesIn = (d: Dataset, p: Period): Route[] => d.routes.filter((r) => r.start === undefined || (r.start >= p.from && r.start <= p.to)).sort((a, b) => b.distanceM - a.distanceM);

export function App() {
  const demo = new URLSearchParams(location.search).get('sample');
  const [data, setData] = useState<Dataset | null>(() => (demo ? sampleYear() : null));
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [periodKey, setPeriodKey] = useState<string | null>(null);
  const [view, setView] = useState<'day' | 'year'>(() => (demo === 'year' ? 'year' : 'day'));
  const [dayIndex, setDayIndex] = useState<number | null>(null);
  const [sharing, setSharing] = useState<string | false>(() => (demo === 'share' ? 'day' : false));

  const periods = useMemo(() => (data ? periodsFor(data) : []), [data]);
  const period = periods.find((p) => p.key === periodKey) ?? periods[0];
  const w = useMemo(() => (data && period ? wrap(data, period) : null), [data, period]);
  const rows = useMemo(() => (data ? allDays(data) : []), [data]);
  const inPeriod = useMemo(() => (data && period ? dayRows(data, period) : []), [data, period]);
  const found = useMemo(() => findings(inPeriod), [inPeriod]);
  const index = dayIndex ?? Math.max(0, rows.length - 1);

  const load = useCallback(async (files: File[]) => {
    setError(null);
    setStatus('Opening…');
    try {
      const d = await readFiles(files, setStatus);
      if (!d.activities.length && !d.days.length) {
        setError("Couldn't find activities, daily summaries or sleep in that. Try the ZIP from Garmin's “Export your data”, or the CSV from Garmin Connect's Activities list.");
        setStatus(null);
        return;
      }
      setData(d); setPeriodKey(null); setView('day'); setDayIndex(null);
    } catch (e) {
      setError(`That file couldn't be read (${(e as Error).message}).`);
    }
    setStatus(null);
  }, []);

  /** GPX or TCX files added later. Returns how many could be read. */
  const addRoutes = async (files: File[]) => {
    const read = (await Promise.all(files.map(async (f) => parseRoute(await f.text(), f.name)))).filter((r): r is Route => !!r);
    if (read.length && data) setData({ ...data, sample: data.sample, routes: [...(data.sample ? [] : data.routes), ...read], activities: data.sample ? data.activities : joinRoutes(data.activities, read) });
    return read.length;
  };

  const src = useMemo<Source | null>(() => (w && data && period ? { w, rows: inPeriod, all: rows, index, found, routes: routesIn(data, period) } : null), [data, period, w, inPeriod, rows, index, found]);

  if (demo === 'cards' && src) {
    const ids = ['around', 'hours', 'route', 'routes', 'distance', 'energy', 'climb', 'weekday', 'mix', 'heart', 'insight', 'summary'];
    const picks = ids.map((id) => POSTERS.find((p) => p.id === id)).filter((p): p is Poster => !!p && p.when(src));
    const story = FORMATS[0];
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 14, padding: 16, background: '#0e0e10', minHeight: '100vh', boxSizing: 'border-box', alignContent: 'center' }}>
        <style>{`.cards-cell canvas{width:100%!important;height:100%!important;display:block}`}</style>
        {picks.map((item, i) => {
          const scheme = SCHEMES.find((s) => s.id === item.scheme) ?? SCHEMES[0];
          const look: Look = { scheme, format: story, shape: 'full', seed: 11 + i * 7, words: true, unit: 0, name: 'Alya', hideEnds: true };
          return (
            <div key={item.id} className="cards-cell" style={{ aspectRatio: '9 / 16', borderRadius: 10, overflow: 'hidden' }}>
              <PosterView poster={item} src={src} look={look} width={540} />
            </div>
          );
        })}
      </div>
    );
  }

  if (!data || !w || !src) {
    return (
      <Landing
        onFiles={load}
        onSample={(posterId) => {
          setData(sampleYear());
          setView(posterId ? 'year' : 'day');
          setDayIndex(null);
          setSharing(posterId ?? false);
        }}
        status={status}
        error={error}
      />
    );
  }

  const tab = (id: 'day' | 'year', label: string) => <button aria-current={view === id ? 'page' : undefined} onClick={() => { setView(id); window.scrollTo(0, 0); }}>{label}</button>;

  return (
    <div className={`reader on-${view}`}>
      <header className="reader-bar">
        <span className="logo"><i />splits</span>
        <nav aria-label="Views">{tab('day', 'Day')}{tab('year', 'Year')}</nav>
        {view === 'year' && (
          <select value={period.key} onChange={(e) => setPeriodKey(e.target.value)} aria-label="Period">
            {periods.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
        )}
        <button className="again" onClick={() => { setData(null); setPeriodKey(null); }}>Open another export</button>
        <button className="share-btn" onClick={() => setSharing(view === 'day' ? 'day' : 'around')}>Share</button>
      </header>
      {view === 'day'
        ? <Day rows={rows} index={index} onIndex={setDayIndex} />
        : <Year key={period.key} found={found} data={data} w={w} onDay={(date) => { const i = rows.findIndex((r) => r.date === date); if (i >= 0) { setDayIndex(i); setView('day'); window.scrollTo(0, 0); } }} />}
      {sharing && <Share src={src} first={sharing} onRoutes={addRoutes} onClose={() => setSharing(false)} />}
    </div>
  );
}

// ---------------------------------------------------------------------------

function Lock() {
  return <svg viewBox="0 0 16 16" className="ico"><rect x="3" y="7" width="10" height="7" rx="2" /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" /></svg>;
}

const SHOWCASE: Array<{ id: string; label: string; scheme: string; layout: LayoutId; face: string }> = [
  { id: 'around', label: 'All round', scheme: 'ember', layout: 'dial', face: 'uncut' },
  { id: 'route', label: 'GPS route', scheme: 'aurora', layout: 'poster', face: 'basteleur' },
  { id: 'day', label: 'This day', scheme: 'water', layout: 'dial', face: 'allo' },
  { id: 'insight', label: 'Journal', scheme: 'paper', layout: 'journal', face: 'feroniapi' },
];

type Pose = { x: number; y: number; r: number; s: number; o: number; b: number; z: number };
const POSES: Record<number, Pose> = {
  0: { x: 0, y: 0, r: 0, s: 1, o: 1, b: 1, z: 3 },
  1: { x: 142, y: 8, r: 8, s: 0.86, o: 0.76, b: 0.78, z: 2 },
  2: { x: 0, y: 18, r: 0, s: 0.72, o: 0, b: 0.6, z: 0 },
  3: { x: -142, y: 8, r: -8, s: 0.86, o: 0.72, b: 0.74, z: 1 },
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const SLOT_NAME = ['front', 'right', 'back', 'left'] as const;

const DeckPoster = memo(function DeckPoster({ poster, src, look, live }: { poster: Poster; src: Source; look: Look; live: boolean }) {
  return <PosterView poster={poster} src={src} look={look} width={296} live={live} />;
});

function Landing({ onFiles, onSample, status, error }: { onFiles: (f: File[]) => void; onSample: (posterId?: string) => void; status: string | null; error: string | null }) {
  const [over, setOver] = useState(false);
  const [active, setActive] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [swiping, setSwiping] = useState(false);
  const swipe = useRef<{ id: number; x: number; lastX: number; lastT: number; vx: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const src = useMemo<Source>(() => {
    const d = sampleYear(), p = periodsFor(d)[0], all = allDays(d), rows = dayRows(d, p);
    return { w: wrap(d, p), rows, all, index: Math.max(0, all.map((r) => r.acts.length > 1 && r.sleepH !== undefined).lastIndexOf(true)), found: findings(rows), routes: routesIn(d, p) };
  }, []);

  const cards = useMemo(() => SHOWCASE.map((c, idx) => ({
    ...c,
    poster: POSTERS.find((p) => p.id === c.id)!,
    look: {
      scheme: SCHEMES.find((x) => x.id === c.scheme)!,
      format: FORMATS[0],
      shape: 'full' as const,
      seed: idx + 1,
      words: true,
      unit: 0,
      layout: c.layout,
      face: FACES.find((f) => f.id === c.face) as Face | undefined,
    },
  })), []);

  const N = cards.length;
  const step = (dir: number) => setActive((n) => (n + dir + N) % N);
  const progress = Math.max(-1, Math.min(1, dragX / 190));

  const onDeckDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button.left, button.right')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    swipe.current = { id: e.pointerId, x: e.clientX, lastX: e.clientX, lastT: e.timeStamp, vx: 0 };
    setSwiping(true);
  };
  const onDeckMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = swipe.current;
    if (!s || s.id !== e.pointerId) return;
    const dt = Math.max(1, e.timeStamp - s.lastT);
    s.vx = (e.clientX - s.lastX) / dt;
    s.lastX = e.clientX;
    s.lastT = e.timeStamp;
    setDragX(Math.max(-210, Math.min(210, e.clientX - s.x)));
  };
  const onDeckCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipe.current || swipe.current.id !== e.pointerId) return;
    swipe.current = null;
    setSwiping(false);
    setDragX(0);
  };
  const onDeckUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = swipe.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const vx = s.vx;
    swipe.current = null;
    setSwiping(false);
    setDragX(0);
    if (dx < -48 || (vx < -0.35 && dx < -16)) step(1);
    else if (dx > 48 || (vx > 0.35 && dx > 16)) step(-1);
  };

  return (
    <div
      className={`landing${over ? ' dragging' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]); }}
    >
      <div className="stage-wrap">
        <div className="stage-glow" aria-hidden />
        <header className="bar">
          <span className="logo"><i />splits</span>
          <span className="badge"><Lock />100% local</span>
          <button className="bar-sample" onClick={() => onSample()}>Sample year →</button>
        </header>

        <main className="hero">
          <section className="hero-copy">
            <h1>
              Your year,<br />
              drawn from<br />
              <em>your watch.</em>
            </h1>
            <p className="sub">
              Drop a Garmin ZIP, CSV, or GPX. Read every day on a 24-hour dial, see what shifts your sleep and pace, and export studio posters from your own numbers.
            </p>

            <div className="hero-actions">
              <div
                className={`drop${over ? ' over' : ''}`}
                onClick={() => input.current?.click()}
                role="button" tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') input.current?.click(); }}
              >
                <input ref={input} type="file" multiple accept=".zip,.json,.csv,.gpx,.tcx" hidden onChange={(e) => onFiles([...(e.target.files ?? [])])} />
                <div className="drop-ico" aria-hidden>
                  <svg viewBox="0 0 24 24"><path d="M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" /></svg>
                </div>
                <div className="drop-text">
                  <b>{status ?? 'Drop your Garmin export'}</b>
                  <span>ZIP, Activities CSV, or GPX — or click to choose</span>
                </div>
              </div>

              <div className="sample-row">
                <button className="sample-cta" onClick={() => onSample()}>Open live sample year →</button>
                <span className="sample-hint">354 sessions · 12 months</span>
              </div>
            </div>
            {error && <p className="error">{error}</p>}
          </section>

          <section className="showcase" aria-label="Swipeable poster deck">
            <div
              className={`deck${swiping ? ' swiping' : ''}`}
              onPointerDown={onDeckDown}
              onPointerMove={onDeckMove}
              onPointerUp={onDeckUp}
              onPointerCancel={onDeckCancel}
            >
              {cards.map((c, idx) => {
                const rel = (idx - active + N) % N;
                const slot = SLOT_NAME[rel];
                const targetRel = progress === 0 ? rel : (rel + (progress < 0 ? N - 1 : 1)) % N;
                const t = Math.abs(progress);
                const A = POSES[rel], B = POSES[targetRel];
                const style = {
                  '--x': `${lerp(A.x, B.x, t)}px`,
                  '--y': `${lerp(A.y, B.y, t)}px`,
                  '--r': `${lerp(A.r, B.r, t)}deg`,
                  '--s': lerp(A.s, B.s, t),
                  '--o': lerp(A.o, B.o, t),
                  '--b': lerp(A.b, B.b, t),
                  zIndex: t > 0.45 ? B.z : A.z,
                } as React.CSSProperties;
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`deck-card ${slot}`}
                    style={style}
                    tabIndex={rel === 2 ? -1 : 0}
                    aria-hidden={rel === 2 || undefined}
                    onClick={() => { if (rel !== 0 && rel !== 2) setActive(idx); }}
                    aria-label={rel === 0 ? `${c.label} poster — swipe to switch` : `Switch to ${c.label} poster`}
                    aria-pressed={rel === 0}
                  >
                    <DeckPoster poster={c.poster} src={src} look={c.look} live={rel === 0 && !swiping} />
                  </button>
                );
              })}
            </div>
            <div className="deck-nav">
              <button className="deck-arrow" onClick={() => step(-1)} aria-label="Previous card">←</button>
              <div className="deck-tabs" role="tablist" aria-label="Preview styles">
                {SHOWCASE.map((c, i) => (
                  <button key={c.id} role="tab" aria-selected={active === i} onClick={() => setActive(i)}>
                    {c.label}
                  </button>
                ))}
              </div>
              <button className="deck-arrow" onClick={() => step(1)} aria-label="Next card">→</button>
            </div>
          </section>
        </main>
      </div>

      <section className="features">
        <div className="features-head">
          <h2>Built like a timepiece, not a dashboard.</h2>
          <p>Runs entirely inside this tab—no account, no cloud sync, no trackers.</p>
        </div>

        <div className="feature-grid">
          <article className="feat">
            <div className="feat-vis vis-dial" aria-hidden>
              <svg viewBox="0 0 180 120">
                <circle cx="90" cy="60" r="46" fill="#0d0c0e" />
                <circle cx="90" cy="60" r="36" fill="none" stroke="#252429" strokeWidth="8" />
                <path d="M 90 24 A 36 36 0 1 1 56 72" fill="none" stroke="#ff6b35" strokeWidth="8" strokeLinecap="round" />
                <circle cx="90" cy="60" r="24" fill="none" stroke="#252429" strokeWidth="5" />
                <path d="M 90 36 A 24 24 0 0 1 114 60" fill="none" stroke="#48c4ff" strokeWidth="5" strokeLinecap="round" />
                <text x="90" y="64" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="700">1:24</text>
              </svg>
            </div>
            <h3>24-hour day dials</h3>
            <p>Sleep, sessions, steps, and resting heart rate mapped around a single clock face—always next to your own rolling baseline.</p>
          </article>

          <article className="feat">
            <div className="feat-vis vis-ticks" aria-hidden>
              <div className="mini-stat">
                <span>7½h+ sleep</span>
                <div className="mini-ticks"><i style={{ width: '88%' }} /><b>95</b></div>
              </div>
              <div className="mini-stat warm">
                <span>Under 6½h</span>
                <div className="mini-ticks"><i style={{ width: '64%' }} /><b>74</b></div>
              </div>
            </div>
            <h3>Findings that compare you to you</h3>
            <p>Plain-language patterns across your year: how sleep shifts your Body Battery, when you move most, and whether your pace is climbing.</p>
          </article>

          <article className="feat">
            <div className="feat-vis vis-type" aria-hidden>
              <div className="type-chips">
                <span style={{ fontFamily: "'Uncut Sans', sans-serif", fontWeight: 700 }}>330</span>
                <span style={{ fontFamily: "'Allo Round', sans-serif", fontWeight: 650 }}>7:30</span>
                <span style={{ fontFamily: "'Maple Mono', monospace", fontWeight: 600 }}>5:05</span>
                <span style={{ fontFamily: "'Basteleur', serif" }}>42k</span>
                <span style={{ fontFamily: "'Feroniapi', serif", fontStyle: 'italic' }}>May</span>
                <span style={{ fontFamily: "'BackOut', sans-serif" }}>14k</span>
              </div>
              <div className="swatch-dots">
                <i style={{ background: '#ff521b' }} /><i style={{ background: '#1668ff' }} /><i style={{ background: '#1a9e6c' }} /><i style={{ background: '#d4e93b' }} /><i style={{ background: '#e8507a' }} /><i style={{ background: '#efe7d6', border: '1px solid #ccc' }} />
              </div>
            </div>
            <h3>19 posters · 8 typefaces</h3>
            <p>Four layouts, eleven paper &amp; shader palettes, GPX route maps with home-privacy trim, transparent stickers, and reusable backgrounds.</p>
          </article>
        </div>
      </section>

      <section className="how">
        <div>
          <span className="num">01</span>
          <h3>Export from Garmin</h3>
          <p>Request a full ZIP in <b>Garmin Connect → Data Management → Export Your Data</b>, or grab an instant <b>Activities CSV</b> / <b>GPX</b> file.</p>
        </div>
        <div>
          <span className="num">02</span>
          <h3>Drop it on this page</h3>
          <p>Splits parses activities, sleep, daily summaries, and routes right inside this tab. Zero uploads, zero servers, zero sign-up.</p>
        </div>
        <div>
          <span className="num">03</span>
          <h3>Read &amp; share</h3>
          <p>Scrub through every day, inspect your full year, and hit <b>Share</b> to export crisp PNGs, stickers, or a ZIP of all 19 cards.</p>
        </div>
      </section>

      <footer className="foot">
        <span>Not made by or affiliated with Garmin. Heart rate, sleep, and calorie figures are device estimates, not medical advice.</span>
        <button className="foot-link" onClick={() => onSample()}>Try sample year →</button>
      </footer>
    </div>
  );
}
