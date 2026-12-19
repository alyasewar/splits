import { useEffect, useMemo, useRef, useState } from 'react';
import { zipSync } from 'fflate';
import { canShareFiles, download, posterBlob, PosterView } from './image';
import { FORMATS, POSTERS, SHAPES, type Format, type Look, type Poster, type Shape, type Source } from './posters';
import { SCHEMES, type Scheme } from './shader';
import { Swatch } from './Swatch';
import './share.css';

const OUTLINE: Record<Shape, string> = { full: 'M3 2h18v28H3z', rounded: 'M9 2h6a6 6 0 0 1 6 6v16a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6V8a6 6 0 0 1 6-6z', arch: 'M3 30V11a9 9 0 0 1 18 0v19z', dip: 'M3 2c4 0 4 5 9 5s5-5 9-5v28H3z' };

/** Pick a picture, change how it looks, then send or save it. */
export function Share({ src, first, onClose }: { src: Source; first: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), file = useRef<HTMLInputElement>(null);
  const items = useMemo(() => POSTERS.filter((p) => p.when(src)), [src]);
  const [id, setId] = useState(items.some((x) => x.id === first) ? first : items[0].id);
  const [scheme, setScheme] = useState<Scheme | null>(null); // null: each picture keeps its own colours
  const [format, setFormat] = useState<Format>(FORMATS[0]);
  const [shape, setShape] = useState<Shape>('full');
  const [seed, setSeed] = useState(1);
  const [words, setWords] = useState(true);
  const [units, setUnits] = useState<Record<string, number>>({});
  const [photo, setPhoto] = useState<ImageBitmap | null>(null);
  const [busy, setBusy] = useState<null | 'one' | 'all'>(null);
  const [problem, setProblem] = useState('');
  const [room, setRoom] = useState({ w: 400, h: 600 });
  const native = useMemo(canShareFiles, []);
  const item = items.find((x) => x.id === id)!;
  const look = (p: Poster): Look => ({ scheme: scheme ?? SCHEMES.find((s) => s.id === p.scheme)!, format, shape, seed, words, unit: units[p.id] ?? 0, photo: photo ?? undefined });
  const now = look(item);

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const fit = () => setRoom(window.innerWidth < 900 ? { w: window.innerWidth - 64, h: window.innerHeight * 0.46 } : { w: Math.min(660, window.innerWidth * 0.46), h: window.innerHeight - 110 });
    fit(); window.addEventListener('resize', fit);
    return () => { window.removeEventListener('resize', fit); el.close(); };
  }, []);

  const width = Math.min(room.w, (room.h * format.w) / format.h);
  const name = (p: Poster) => `splits-${p.id === 'day' ? src.all[src.index].date : `${src.w.period.key}-${p.id}`}-${format.id}.png`;
  const run = async (kind: 'one' | 'all', work: () => Promise<void>) => {
    setBusy(kind); setProblem('');
    try { await work(); } catch { setProblem("The image couldn't be drawn. Try again, or try another one."); } finally { setBusy(null); }
  };
  const one = (send: boolean) => run('one', async () => {
    const blob = await posterBlob(item, src, now);
    if (send) {
      try { await navigator.share({ files: [new File([blob], name(item), { type: 'image/png' })] }); } catch (e) { if ((e as Error).name !== 'AbortError') download(blob, name(item)); }
    } else download(blob, name(item));
  });
  const all = () => run('all', async () => {
    const files: Record<string, Uint8Array> = {};
    for (const p of items) files[name(p)] = new Uint8Array(await (await posterBlob(p, src, look(p))).arrayBuffer());
    download(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: 'application/zip' }), `splits-${src.w.period.key}-${format.id}.zip`);
  });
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
                  <button key={p.id} aria-pressed={p.id === id} onClick={() => setId(p.id)}><span inert><PosterView poster={p} src={src} look={{ ...look(p), format: FORMATS[1], words: false }} width={96} /></span>{p.name}</button>
                ))}
              </div>
            </section>
            {item.units && (
              <section><h3>Count it in</h3><div className="words">{item.units.map((u, i) => <button key={u} aria-pressed={now.unit === i} onClick={() => setUnits({ ...units, [item.id]: i })}>{u}</button>)}</div></section>
            )}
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
            <section className="extras">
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
          </footer>
        </div>
      </div>
    </dialog>
  );
}
