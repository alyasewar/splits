import { useEffect, useMemo, useRef, useState } from 'react';
import { zipSync } from 'fflate';
import { canShareFiles, download, posterBlob, PosterView } from './image';
import { autoFace, FACES, FORMATS, LAYOUTS, POSTERS, SHAPES, type Face, type Format, type LayoutId, type Look, type Poster, type Shape, type Source } from './posters';
import { SCHEMES, type Scheme } from './shader';
import { Swatch } from './Swatch';
import './share.css';

const OUTLINE: Record<Shape, string> = { full: 'M3 2h18v28H3z', rounded: 'M9 2h6a6 6 0 0 1 6 6v16a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6V8a6 6 0 0 1 6-6z', arch: 'M3 30V11a9 9 0 0 1 18 0v19z', dip: 'M3 2c4 0 4 5 9 5s5-5 9-5v28H3z', circle: 'M12 7a9 9 0 1 0 0 18a9 9 0 1 0 0-18z' };

// One small drawing per layout.
const PLAN: Record<LayoutId, React.ReactNode> = {
  dial: <><circle cx="12" cy="13" r="8" /><circle cx="12" cy="13" r="4" /><path d="M4 26h16M4 29h10" /></>, poster: <><path d="M3 17c4-9 6-3 9-8s6 2 9-3" /><path strokeWidth="5" d="M4 25h16" /></>,
  tiles: <path d="M3 3h18v13H3zM3 19h8v10H3zM13.500 19H21v10h-7.500z" />, journal: <path d="M3 5h18M3 10h14M3 15h17M3 20h9" strokeWidth="2.600" />,
};
const savedName = () => { try { return localStorage.getItem('splits-name') ?? ''; } catch { return ''; } };

/** Pick a picture, change how it looks, then send or save it. */
export function Share({ src, first, onRoutes, onClose }: { src: Source; first: string; onRoutes: (f: File[]) => Promise<number>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), file = useRef<HTMLInputElement>(null), gpx = useRef<HTMLInputElement>(null);
  const items = useMemo(() => POSTERS.filter((p) => p.when(src)), [src]);
  const [id, setId] = useState(items.some((x) => x.id === first) ? first : items[0].id);
  const [scheme, setScheme] = useState<Scheme | null>(null); // null: each picture keeps its own colours
  const [format, setFormat] = useState<Format>(FORMATS[0]);
  const [layout, setLayout] = useState<LayoutId | null>(null); // null: each picture keeps its own
  const [face, setFace] = useState<Face | null>(null); // null: each layout keeps its own
  const [name, setName] = useState(savedName);
  const [hideEnds, setHideEnds] = useState(true);
  const [shape, setShape] = useState<Shape>('full');
  const [seed, setSeed] = useState(1);
  const [words, setWords] = useState(true);
  const [units, setUnits] = useState<Record<string, number>>({});
  const [photo, setPhoto] = useState<ImageBitmap | null>(null);
  const [busy, setBusy] = useState<null | 'one' | 'all' | 'part'>(null);
  const [problem, setProblem] = useState('');
  const [room, setRoom] = useState({ w: 400, h: 600 });
  const native = useMemo(canShareFiles, []);
  const item = items.find((x) => x.id === id) ?? items[0];
  const look = (p: Poster): Look => ({ scheme: scheme ?? SCHEMES.find((s) => s.id === p.scheme)!, format, shape, seed, words, layout: layout ?? undefined, face: face ?? undefined, name, hideEnds, unit: units[p.id] ?? 0, photo: photo ?? undefined });
  const now = look(item);

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const fit = () => setRoom(window.innerWidth < 900 ? { w: window.innerWidth - 64, h: window.innerHeight * 0.46 } : { w: Math.min(660, window.innerWidth * 0.46), h: window.innerHeight - 110 });
    fit(); window.addEventListener('resize', fit);
    return () => { window.removeEventListener('resize', fit); el.close(); };
  }, []);

  const width = Math.min(room.w, (room.h * format.w) / format.h);
  const fileName = (p: Poster) => `splits-${p.id === 'day' ? src.all[src.index].date : `${src.w.period.key}-${p.id}`}-${format.id}.png`;
  const run = async (kind: 'one' | 'all' | 'part', work: () => Promise<void>) => {
    setBusy(kind); setProblem('');
    try { await work(); } catch { setProblem("The image couldn't be drawn. Try again, or try another one."); } finally { setBusy(null); }
  };
  const one = (send: boolean) => run('one', async () => {
    const blob = await posterBlob(item, src, now);
    if (send) {
      try { await navigator.share({ files: [new File([blob], fileName(item), { type: 'image/png' })] }); } catch (e) { if ((e as Error).name !== 'AbortError') download(blob, fileName(item)); }
    } else download(blob, fileName(item));
  });
  const all = () => run('all', async () => {
    const files: Record<string, Uint8Array> = {};
    for (const p of items) files[fileName(p)] = new Uint8Array(await (await posterBlob(p, src, look(p))).arrayBuffer());
    download(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: 'application/zip' }), `splits-${src.w.period.key}-${format.id}.zip`);
  });
  const part = (only: 'sticker' | 'background') => run('part', async () => download(await posterBlob(item, src, { ...now, only }), only === 'background' ? `splits-background-${now.scheme.id}-${seed}-${format.id}.png` : fileName(item).replace('.png', '-sticker.png')));
  const addRoutes = async (list: FileList | null) => { if (!list?.length) return; const n = await onRoutes([...list]); if (n) { setProblem(''); setId('route'); } else setProblem("There was no route in that. In Garmin Connect, open an activity and choose Export to GPX."); };
  const rename = (v: string) => { setName(v); try { localStorage.setItem('splits-name', v); } catch { /* private window */ } };
  const choose = async (f?: File) => { if (!f) return; try { setPhoto(await createImageBitmap(f)); setProblem(''); } catch { setProblem("That photo couldn't be opened. Try a JPEG or PNG."); } };

  return (
    <dialog ref={dialog} className="share" aria-labelledby="share-title" onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === dialog.current) onClose(); }}>
      <div className="share-in">
        <div className="share-big"><div className="paper-edge"><PosterView poster={item} src={src} look={now} width={width} live={!busy} /></div></div>
        <div className="share-side">
          <header><h2 id="share-title">Make an image</h2><button className="x" onClick={onClose} aria-label="Close">×</button></header>
          <div className="share-scroll">
            <section aria-label="Picture">
              <div className="thumbs">
                {items.map((p) => (
                  <button key={p.id} aria-pressed={p.id === id} onClick={() => setId(p.id)}><span inert><PosterView poster={p} src={src} look={{ ...look(p), format: FORMATS[0], words: false }} width={108} /></span>{p.name}</button>
                ))}
              </div>
            </section>
            <section>
              <h3>Layout</h3>
              <div className="plans">{LAYOUTS.map((l) => <button key={l.id} aria-pressed={(layout ?? item.layout) === l.id} onClick={() => setLayout(l.id)}><svg viewBox="0 0 24 32" aria-hidden>{PLAN[l.id]}</svg>{l.name}</button>)}</div>
              {layout && <button className="plain" onClick={() => setLayout(null)}>Let each picture choose</button>}
            </section>
            {item.units && (
              <section><h3>{item.unitLabel}</h3><div className="words">{item.units.map((u, i) => <button key={u} aria-pressed={now.unit === i} onClick={() => setUnits({ ...units, [item.id]: i })}>{u}</button>)}</div></section>
            )}
            <section>
              <h3>Typeface</h3>
              <div className="faces">{FACES.map((f) => { const on = (face ?? autoFace(item, src, now, layout ?? item.layout)).id === f.id; return <button key={f.id} aria-pressed={on} onClick={() => setFace(face?.id === f.id ? null : f)}><b style={{ fontFamily: f.css, fontWeight: f.weight ?? 600, fontStyle: f.style, letterSpacing: f.track }}>7:30</b>{f.name}</button>; })}</div>
            </section>
            <section>
              <h3>Colour and paper</h3>
              <div className="swatches">
                <button aria-pressed={!scheme} onClick={() => setScheme(null)}><span className="mixed" />Mixed</button>
                {SCHEMES.map((s) => <button key={s.id} aria-pressed={scheme?.id === s.id} onClick={() => setScheme(s)}><Swatch scheme={s} />{s.name}</button>)}
              </div>
            </section>
            <div className="row">
              <section><h3>Shape</h3><div className="shapes">{SHAPES.map((s) => <button key={s.id} aria-pressed={shape === s.id} aria-label={s.name} title={s.name} onClick={() => setShape(s.id)}><svg viewBox="0 0 24 32" aria-hidden><path d={OUTLINE[s.id]} /></svg></button>)}</div></section>
              <section><h3>Size</h3><div className="shapes">{FORMATS.map((f) => <button key={f.id} aria-pressed={format.id === f.id} aria-label={`${f.name}, ${f.w} by ${f.h}`} title={`${f.name}, ${f.w} × ${f.h}`} onClick={() => setFormat(f)}><i style={{ aspectRatio: `${f.w} / ${f.h}`, [f.w > f.h ? 'width' : 'height']: 30 }} /></button>)}</div></section>
            </div>
            <section className="yours">
              <label><h3>Your name on it</h3><input value={name} maxLength={24} placeholder="Leave empty for none" onChange={(e) => rename(e.target.value)} /></label>
              {['route'].includes(item.id) && <label className="check"><input type="checkbox" checked={hideEnds} onChange={(e) => setHideEnds(e.target.checked)} />Hide the first and last 300 m, so it doesn't show where you live</label>}
            </section>
            <section className="extras">
              <button onClick={() => gpx.current!.click()}>Add a route (GPX)</button>
              <input ref={gpx} type="file" accept=".gpx,.tcx" multiple hidden onChange={(e) => { addRoutes(e.target.files); e.target.value = ''; }} />
              <button onClick={() => setSeed(1 + Math.floor(Math.random() * 900))}>New texture</button>
              <button aria-pressed={words} onClick={() => setWords(!words)}>{words ? 'Hide the sentence' : 'Show the sentence'}</button>
              <button onClick={() => (photo ? setPhoto(null) : file.current!.click())}>{photo ? 'Remove photo' : 'Use my photo'}</button>
              <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ''; }} />
            </section>
          </div>
          {problem && <p className="error" role="alert">{problem}</p>}
          <footer>
            {native && <button className="go" disabled={!!busy} onClick={() => one(true)}>{busy === 'one' ? 'Drawing…' : 'Share'}</button>}
            <button className={native ? '' : 'go'} disabled={!!busy} onClick={() => one(false)}>{busy === 'one' && !native ? 'Drawing…' : 'Save image'}</button>
            <button disabled={!!busy} onClick={all}>{busy === 'all' ? 'Drawing…' : `Save all ${items.length}`}</button>
            <button disabled={!!busy} onClick={() => part('sticker')}>Sticker</button>
            <button disabled={!!busy} onClick={() => part('background')}>Background only</button>
          </footer>
        </div>
      </div>
    </dialog>
  );
}
