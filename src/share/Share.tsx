import { useEffect, useMemo, useRef, useState } from 'react';
import { zipSync } from 'fflate';
import { CARDS } from '../cards/Cards';
import { usualBefore } from '../lib/day';
import { DOW, MONTHS, type Wrap } from '../lib/wrap';
import type { DayRow } from '../lib/year';
import { DayCard } from './DayCard';
import { canShareFiles, cardBlob, download, Scaled } from './image';
import './share.css';

/** Pick a picture, look at it full size, then send or save it. */
export function Share({ w, rows, index, first, onClose }: { w: Wrap; rows: DayRow[]; index: number; first: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), big = useRef<HTMLDivElement>(null), thumbs = useRef<HTMLDivElement>(null);
  const day = rows[index], usual = useMemo(() => usualBefore(rows, index), [rows, index]);
  const d = new Date(day.t);
  const items = useMemo(() => [
    { id: 'day', label: `${DOW[(d.getUTCDay() + 6) % 7].slice(0, 3)} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`, el: <DayCard day={day} usual={usual} /> },
    ...CARDS.filter((c) => c.when(w)).map((c) => ({ id: c.id, label: c.label, el: <c.C w={w} live={false} /> })),
  ], [w, day, usual]);
  const [id, setId] = useState(items.some((x) => x.id === first) ? first : items[0].id);
  const [busy, setBusy] = useState<null | 'one' | 'all'>(null);
  const [problem, setProblem] = useState('');
  const item = items.find((x) => x.id === id)!;
  const native = useMemo(canShareFiles, []);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const fit = () => setScale(window.innerWidth < 820 ? Math.min(0.72, (window.innerHeight - 440) / 640) : Math.min(1.1, (window.innerHeight - 90) / 640));
    fit(); window.addEventListener('resize', fit);
    return () => { window.removeEventListener('resize', fit); el.close(); };
  }, []);

  const name = (x: string) => `splits-${x === 'day' ? day.date : `${w.period.key}-${x}`}.png`;
  const run = async (kind: 'one' | 'all', work: () => Promise<void>) => {
    setBusy(kind); setProblem('');
    try { await work(); } catch { setProblem("The image couldn't be drawn. Try again, or try another one."); } finally { setBusy(null); }
  };
  const one = (send: boolean) => run('one', async () => {
    const blob = await cardBlob(big.current!.querySelector<HTMLElement>('.card')!);
    if (send) {
      try { await navigator.share({ files: [new File([blob], name(id), { type: 'image/png' })] }); } catch (e) { if ((e as Error).name !== 'AbortError') download(blob, name(id)); }
    } else download(blob, name(id));
  });
  const all = () => run('all', async () => {
    const files: Record<string, Uint8Array> = {};
    for (const x of items) {
      const node = thumbs.current!.querySelector<HTMLElement>(`[data-id="${x.id}"] .card`)!;
      files[name(x.id)] = new Uint8Array(await (await cardBlob(node)).arrayBuffer());
    }
    download(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: 'application/zip' }), `splits-${w.period.key}.zip`);
  });

  return (
    <dialog ref={dialog} className="share" aria-labelledby="share-title" onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === dialog.current) onClose(); }}>
      <div className="share-in">
        <div className="share-big still" ref={big}><Scaled scale={scale}>{item.el}</Scaled></div>
        <div className="share-side">
          <header><h2 id="share-title">Share an image</h2><button className="x" onClick={onClose} aria-label="Close">×</button></header>
          <p>This day, or something from {w.period.key === 'last12' ? 'the last 12 months' : w.period.label}. Images are drawn here on your device.</p>
          <div className="share-thumbs still" ref={thumbs}>
            {items.map((x) => (
              <button key={x.id} data-id={x.id} aria-pressed={x.id === id} onClick={() => setId(x.id)}><span className="thumb" inert><Scaled scale={0.29}>{x.el}</Scaled></span>{x.label}</button>
            ))}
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
