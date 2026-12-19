import { useEffect, useRef, useState } from 'react';
import { drawPoster, fontsReady, type Look, type Poster, type Source } from './posters';
import { paintBackground, type Scheme } from './shader';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Calls `draw` with a slow clock while the canvas is on screen; once only if motion is turned off. */
function useDrift(ref: React.RefObject<HTMLCanvasElement | null>, live: boolean, draw: (el: HTMLCanvasElement, time: number) => void) {
  const latest = useRef(draw); latest.current = draw;
  const clock = useRef(0);
  useEffect(() => { if (ref.current) latest.current(ref.current, clock.current); });
  useEffect(() => {
    const el = ref.current;
    if (!live || !el || still()) return;
    let raf = 0, last = 0, seen = true;
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); io.observe(el);
    const tick = (t: number) => { raf = requestAnimationFrame(tick); if (!seen || t - last < 66) return; clock.current += last ? Math.min(0.1, (t - last) / 1000) : 0; last = t; latest.current(el, clock.current); };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); io.disconnect(); };
  }, [live, ref]);
}

export function useFonts() {
  const [ready, setReady] = useState(false);
  useEffect(() => { fontsReady().then(() => setReady(true), () => setReady(true)); }, []);
  return ready;
}

export function PosterView({ poster, src, look, width, live = false }: { poster: Poster; src: Source; look: Look; width: number; live?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), ready = useFonts(), height = (width * look.format.h) / look.format.w, d = Math.min(2, window.devicePixelRatio || 1);
  useDrift(ref, live, (el, time) => {
    const w = Math.round(width * d), h = Math.round(height * d);
    if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
    if (ready) drawPoster(el, poster, src, look, time);
  });
  return <canvas ref={ref} style={{ width, height, display: 'block' }} role="img" aria-label={(() => { const t = poster.make(src, look.unit); return `${t.label} ${t.big} ${t.after ?? ''}. ${t.say}`; })()} />;
}

/** The same shader, behind part of a page. */
export function Backdrop({ scheme, seed = 2 }: { scheme: Scheme; seed?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useDrift(ref, true, (el, time) => {
    const w = el.clientWidth, h = el.clientHeight; if (!w) return;
    if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
    paintBackground(el.getContext('2d')!, scheme, 0, 0, w, h, seed, time);
  });
  return <canvas ref={ref} className="backdrop" aria-hidden />;
}

export async function posterBlob(poster: Poster, src: Source, look: Look) {
  await fontsReady();
  const el = document.createElement('canvas'); el.width = look.format.w; el.height = look.format.h;
  drawPoster(el, poster, src, look);
  const blob = await new Promise<Blob | null>((done) => el.toBlob(done, 'image/png'));
  if (!blob) throw new Error('Could not draw the image');
  return blob;
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const canShareFiles = () => {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  return !!nav.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] });
};
