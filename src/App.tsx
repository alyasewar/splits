import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toBlob } from 'html-to-image';
import { zipSync } from 'fflate';
import { readFiles } from './lib/ingest';
import { sampleYear } from './lib/sample';
import { periodsFor, wrap, type Wrap } from './lib/wrap';
import type { Dataset } from './lib/types';
import { CARDS, type CardDef } from './cards/Cards';
import { Year } from './year/Year';

const W = 360, H = 640;

function Scaled({ scale, children }: { scale: number; children: ReactNode }) {
  return (
    <div className="scaled" style={{ width: W * scale, height: H * scale }}>
      <div style={{ transform: `scale(${scale})`, transformOrigin: '0 0', width: W, height: H }}>{children}</div>
    </div>
  );
}

async function cardBlob(node: HTMLElement) {
  const blob = await toBlob(node, { pixelRatio: 3, cacheBust: true, width: W, height: H });
  if (!blob) throw new Error('Could not draw the card');
  return blob;
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function shareOrSave(node: HTMLElement, name: string) {
  const blob = await cardBlob(node);
  const file = new File([blob], name, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file] }); return; } catch { /* cancelled: fall through to download */ }
  }
  download(blob, name);
}

export function App() {
  const [data, setData] = useState<Dataset | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [periodKey, setPeriodKey] = useState<string | null>(null);
  const [view, setView] = useState<'year' | 'story' | 'grid'>('year');

  const periods = useMemo(() => (data ? periodsFor(data) : []), [data]);
  const period = periods.find((p) => p.key === periodKey) ?? periods[0];
  const w = useMemo(() => (data && period ? wrap(data, period) : null), [data, period]);
  const cards = useMemo(() => (w ? CARDS.filter((c) => c.when(w)) : []), [w]);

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
      setData(d); setPeriodKey(null); setView('year');
    } catch (e) {
      setError(`That file couldn't be read (${(e as Error).message}).`);
    }
    setStatus(null);
  }, []);

  if (!data || !w) return <Landing onFiles={load} onSample={() => { setData(sampleYear()); setView('year'); }} status={status} error={error} />;

  const controls = (
    <div className="controls">
      <select value={period.key} onChange={(e) => setPeriodKey(e.target.value)} aria-label="Period">
        {periods.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
      </select>
      <div className="seg">
        <button onClick={() => setView('year')}>Year</button>
        <button className={view === 'story' ? 'on' : ''} onClick={() => setView('story')}>Story</button>
        <button className={view === 'grid' ? 'on' : ''} onClick={() => setView('grid')}>All cards</button>
      </div>
      <button className="ghost" onClick={() => { setData(null); setPeriodKey(null); }}>Start over</button>
    </div>
  );

  if (view === 'year') {
    return (
      <div className="reader">
        <header className="reader-bar">
          <span className="logo"><i />splits</span>
          <nav aria-label="Views">
            <button aria-current="page">Year</button>
            <button onClick={() => setView('story')}>Story</button>
            <button onClick={() => setView('grid')}>Cards to share</button>
          </nav>
          <select value={period.key} onChange={(e) => setPeriodKey(e.target.value)} aria-label="Period">
            {periods.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
          <button className="again" onClick={() => { setData(null); setPeriodKey(null); }}>Open another export</button>
        </header>
        <Year key={period.key} data={data} w={w} />
      </div>
    );
  }

  return view === 'story'
    ? <Story key={period.key} w={w} cards={cards} controls={controls} onGrid={() => setView('grid')} />
    : <Grid w={w} cards={cards} controls={controls} />;
}

// ---------------------------------------------------------------------------

function Lock() {
  return <svg viewBox="0 0 16 16" className="ico"><rect x="3" y="7" width="10" height="7" rx="2" /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" /></svg>;
}

function Landing({ onFiles, onSample, status, error }: { onFiles: (f: File[]) => void; onSample: () => void; status: string | null; error: string | null }) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const preview = useMemo(() => { const d = sampleYear(); return wrap(d, periodsFor(d)[0]); }, []);
  const fan = ['sports', 'cover', 'clock'].map((id) => CARDS.find((c) => c.id === id)!);
  return (
    <div className="landing">
      <header className="bar">
        <span className="logo"><i />splits</span>
        <span className="badge"><Lock />Runs entirely in your browser. Nothing is uploaded.</span>
      </header>

      <main className="hero">
        <section className="hero-copy">
          <p className="kicker">A year-in-review for your Garmin data</p>
          <h1>Your year,<br /><em>told in splits.</em></h1>
          <p className="sub">Drop in your Garmin export and get a story of cards: your distance in marathons, your calories in burgers, the hour you love to move, your longest streak, and what your sleep has to do with your pace. Save any card as an image to share.</p>

          <div
            className={`drop${over ? ' over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); onFiles([...e.dataTransfer.files]); }}
            onClick={() => input.current?.click()}
            role="button" tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') input.current?.click(); }}
          >
            <input ref={input} type="file" multiple accept=".zip,.json,.csv" hidden onChange={(e) => onFiles([...(e.target.files ?? [])])} />
            <div className="drop-ico" aria-hidden><svg viewBox="0 0 24 24"><path d="M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" /></svg></div>
            <div>
              <b>{status ?? 'Drop your export here'}</b>
              <span>ZIP from “Export your data”, or an Activities CSV. Or click to choose.</span>
            </div>
          </div>
          {error && <p className="error">{error}</p>}
          <button className="sample" onClick={onSample}>No export to hand? <u>See a sample year</u> →</button>
        </section>

        <section className="fan" aria-hidden>
          {fan.map((c, i) => (
            <div key={c.id} className={`fan-card still f${i}`}><Scaled scale={0.78}><c.C w={preview} live={false} /></Scaled></div>
          ))}
        </section>
      </main>

      <section className="how">
        <div>
          <span className="num">01</span>
          <h3>Ask Garmin for your data</h3>
          <p>Sign in to your Garmin account, open <b>Data Management → Export Your Data</b> and request the export. Garmin emails a link to a ZIP, which can take a few days. For something quicker, open <b>Activities</b> in Garmin Connect on the web and use <b>Export CSV</b>. That gives activities only.</p>
        </div>
        <div>
          <span className="num">02</span>
          <h3>Drop it here</h3>
          <p>The ZIP is opened in this tab. Splits reads the activity, sleep and daily summary files inside and ignores the rest. Nothing is sent anywhere: there's no account, no server and no analytics.</p>
        </div>
        <div>
          <span className="num">03</span>
          <h3>Keep the cards you like</h3>
          <p>Flip through the story, pick a year or the last twelve months, and save cards as 1080×1920 images for a story or a chat. Close the tab and it's all gone.</p>
        </div>
      </section>
      <footer className="foot">Not made by or affiliated with Garmin. Calories, heart rate and sleep figures are your device's estimates. Nothing here is medical advice.</footer>
    </div>
  );
}

// ---------------------------------------------------------------------------

const DURATION = 7000;

function useFit() {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const f = () => {
      const mobile = window.innerWidth < 640;
      const h = mobile ? window.innerHeight - 140 : window.innerHeight - 170;
      const w = mobile ? window.innerWidth - 16 : window.innerWidth - 200;
      setScale(Math.max(0.5, Math.min(h / H, w / W, 1.45)));
    };
    f();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return scale;
}

function Story({ w, cards, controls, onGrid }: { w: Wrap; cards: CardDef[]; controls: ReactNode; onGrid: () => void }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const stillRef = useRef<HTMLDivElement>(null);
  const scale = useFit();
  const card = cards[Math.min(i, cards.length - 1)];

  const go = useCallback((d: number) => { setI((x) => Math.max(0, Math.min(cards.length - 1, x + d))); setElapsed(0); }, [cards.length]);

  useEffect(() => {
    if (paused) return;
    let raf = 0, last = performance.now();
    const tick = (t: number) => {
      setElapsed((e) => {
        const n = e + (t - last);
        if (n >= DURATION) {
          if (i < cards.length - 1) { setI(i + 1); return 0; }
          setPaused(true); return DURATION;
        }
        return n;
      });
      last = t;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paused, i, cards.length]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === ' ') { e.preventDefault(); setPaused((p) => !p); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [go]);

  const save = async () => {
    const node = stillRef.current?.querySelector('.card') as HTMLElement | null;
    if (!node) return;
    setBusy(true); setPaused(true);
    try { await shareOrSave(node, `splits-${w.period.key}-${card.id}.png`); } finally { setBusy(false); }
  };

  return (
    <div className="story" style={{ ['--tint' as string]: card.tint }}>
      <div className="story-bg" />
      <header className="bar story-bar">
        <span className="logo"><i />splits</span>
        {controls}
      </header>

      <div className="stage">
        <button className="nav prev" onClick={() => go(-1)} disabled={i === 0} aria-label="Previous card">‹</button>
        <div className="player" style={{ width: W * scale }}>
          <div className="progress">
            {cards.map((c, k) => <i key={c.id} onClick={() => { setI(k); setElapsed(0); }}><b style={{ width: k < i ? '100%' : k === i ? `${(elapsed / DURATION) * 100}%` : '0%' }} /></i>)}
          </div>
          <div
            className="frame" ref={ref}
            onPointerDown={() => setPaused(true)}
            onPointerUp={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const x = (e.clientX - r.left) / r.width;
              if (e.pointerType !== 'mouse' || e.button === 0) {
                if (x < 0.3) go(-1); else if (x > 0.7) go(1);
              }
              setPaused(false);
            }}
          >
            <Scaled scale={scale}><card.C key={card.id} w={w} live /></Scaled>
          </div>
          <div className="still offscreen" ref={stillRef} aria-hidden><card.C w={w} live={false} /></div>
          <div className="toolbar">
            <span className="count">{i + 1} / {cards.length} · {card.label}</span>
            <button onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Play' : 'Pause'}>{paused ? '▶' : '❚❚'}</button>
            <button className="primary" onClick={save} disabled={busy}>{busy ? 'Drawing…' : 'Save card'}</button>
            {i === cards.length - 1 && <button onClick={onGrid}>All cards</button>}
          </div>
        </div>
        <button className="nav next" onClick={() => go(1)} disabled={i === cards.length - 1} aria-label="Next card">›</button>
      </div>
    </div>
  );
}

function Grid({ w, cards, controls }: { w: Wrap; cards: CardDef[]; controls: ReactNode }) {
  const refs = useRef<Record<string, HTMLDivElement | null>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const saveOne = async (id: string) => {
    const node = refs.current[id]?.querySelector('.card') as HTMLElement | null;
    if (!node) return;
    setBusy(id);
    try { await shareOrSave(node, `splits-${w.period.key}-${id}.png`); } finally { setBusy(null); }
  };
  const saveAll = async () => {
    setBusy('all');
    try {
      const files: Record<string, Uint8Array> = {};
      for (const c of cards) {
        const node = refs.current[c.id]?.querySelector('.card') as HTMLElement | null;
        if (node) files[`${String(cards.indexOf(c) + 1).padStart(2, '0')}-${c.id}.png`] = new Uint8Array(await (await cardBlob(node)).arrayBuffer());
      }
      download(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: 'application/zip' }), `splits-${w.period.key}.zip`);
    } finally { setBusy(null); }
  };
  return (
    <div className="gridview">
      <header className="bar">
        <span className="logo"><i />splits</span>
        {controls}
      </header>
      <div className="grid-head">
        <h2>{cards.length} cards from {w.period.key === 'last12' ? 'the last 12 months' : w.period.label}</h2>
        <button className="primary" onClick={saveAll} disabled={!!busy}>{busy === 'all' ? 'Drawing…' : 'Save all as ZIP'}</button>
      </div>
      <div className="grid">
        {cards.map((c) => (
          <figure key={c.id}>
            <div className="still" ref={(el) => { refs.current[c.id] = el; }}><Scaled scale={0.62}><c.C w={w} live={false} /></Scaled></div>
            <figcaption><span>{c.label}</span><button onClick={() => saveOne(c.id)} disabled={!!busy}>{busy === c.id ? '…' : 'Save'}</button></figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
