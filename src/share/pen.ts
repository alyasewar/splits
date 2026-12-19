// A 2D canvas with the few marks the pictures are made of, and the typefaces.
import type { Scheme } from './shader';

export type Box = { x: number; y: number; w: number; h: number };
export type Face = { id: string; name: string; css: string; weight?: number; style?: 'italic'; track?: string };
export const FACES: Face[] = [
  { id: 'uncut', name: 'Pro', css: `'Uncut Sans', system-ui, sans-serif`, weight: 700 },
  { id: 'ribes', name: 'Grotesque', css: `'Ribes', sans-serif`, weight: 400 },
  { id: 'allo', name: 'Rounded', css: `'Allo Round', sans-serif`, weight: 650, track: '0.02em' },
  { id: 'maple', name: 'Mono', css: `'Maple Mono', ui-monospace, monospace`, weight: 600 },
  { id: 'basteleur', name: 'Bold', css: `'Basteleur', serif`, weight: 400 },
  { id: 'feroniapi', name: 'Editorial', css: `'Feroniapi', serif`, weight: 400, style: 'italic' },
  { id: 'backout', name: 'BackOut', css: `'BackOut', sans-serif`, weight: 400 },
  { id: 'anthony', name: 'Anthony', css: `'Anthony', sans-serif`, weight: 400 },
];
const SANS = `'Uncut Sans', system-ui, sans-serif`;
export const faceById = (id: string) => FACES.find((f) => f.id === id) ?? FACES[0];
export const fontsReady = () => Promise.all([...FACES.map((f) => document.fonts.load(`${f.style ? `${f.style} ` : ''}${f.weight ?? 600} 40px ${f.css}`)), document.fonts.load(`500 40px ${SANS}`), document.fonts.load(`700 40px ${SANS}`)]);

const TAU = Math.PI * 2;
export const polar = (x: number, y: number, r: number, turn: number): [number, number] => [x + r * Math.sin(turn * TAU), y - r * Math.cos(turn * TAU)];

export class Pen {
  constructor(public c: CanvasRenderingContext2D, public s: Scheme, public face: Face) {}
  get dark() { return this.s.kind === 'glow' || this.s.kind === 'flow'; }
  /** Text weight for sentences and labels. */
  font(size: number, weight = 600) { if ('letterSpacing' in this.c) this.c.letterSpacing = '0px'; this.c.font = `${weight} ${size}px ${SANS}`; }
  big(size: number, face = this.face) { if ('letterSpacing' in this.c) this.c.letterSpacing = face.track ?? '0px'; this.c.font = `${face.style ? `${face.style} ` : ''}${face.weight ?? 600} ${size}px ${face.css}`; }
  text(t: string, x: number, y: number, align: CanvasTextAlign = 'left', color = this.s.ink, alpha = 1) { const c = this.c; c.save(); c.globalAlpha *= alpha; c.fillStyle = color; c.textAlign = align; c.fillText(t, x, y); c.restore(); }
  width(t: string) { return this.c.measureText(t).width; }
  /** Size and cap height at which a display word fills a box. */
  fit(t: string, w: number, h: number, face = this.face) {
    this.big(200, face); const m = this.c.measureText(t), up = Math.max(1, m.actualBoundingBoxAscent);
    const size = Math.min((200 * w) / Math.max(1, m.width), (200 * h) / up); this.big(size, face);
    return { size, up: (up * size) / 200, down: (Math.max(0, m.actualBoundingBoxDescent) * size) / 200, w: (m.width * size) / 200 };
  }
  lines(t: string, width: number) { const out: string[] = []; let line = ''; for (const word of t.split(' ')) { const next = line ? `${line} ${word}` : word; if (line && this.width(next) > width) { out.push(line); line = word; } else line = next; } if (line) out.push(line); return out; }
  line(x0: number, y0: number, x1: number, y1: number, w: number, color = this.s.ink, alpha = 1, cap: CanvasLineCap = 'round') { const c = this.c; c.save(); c.globalAlpha *= alpha; c.strokeStyle = color; c.lineWidth = w; c.lineCap = cap; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.restore(); }
  path(pts: Array<[number, number]>, w: number, color: string | CanvasGradient = this.s.ink, alpha = 1, close = false) { const c = this.c; c.save(); c.globalAlpha *= alpha; c.strokeStyle = color; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath(); for (const [x, y] of pts) c.lineTo(x, y); if (close) c.closePath(); c.stroke(); c.restore(); }
  area(pts: Array<[number, number]>, fill: string | CanvasGradient, alpha = 1) { const c = this.c; c.save(); c.globalAlpha *= alpha; c.fillStyle = fill; c.beginPath(); for (const [x, y] of pts) c.lineTo(x, y); c.closePath(); c.fill(); c.restore(); }
  /** An arc; `from` and `to` are turns, clockwise from the top. */
  arc(x: number, y: number, r: number, from: number, to: number, w: number, color: string | CanvasGradient = this.s.ink, alpha = 1, cap: CanvasLineCap = 'round') { const c = this.c; c.save(); c.globalAlpha *= alpha; c.strokeStyle = color; c.lineWidth = w; c.lineCap = cap; c.beginPath(); c.arc(x, y, Math.max(0.1, r), (from - 0.25) * TAU, (to - 0.25) * TAU); c.stroke(); c.restore(); }
  disc(x: number, y: number, r: number, color: string | CanvasGradient = this.s.ink, alpha = 1) { const c = this.c; c.save(); c.globalAlpha *= alpha; c.fillStyle = color; c.beginPath(); c.arc(x, y, Math.max(0, r), 0, 7); c.fill(); c.restore(); }
  tile(b: Box, r: number, fill: string | CanvasGradient, alpha = 1) { const c = this.c; c.save(); c.globalAlpha *= alpha; c.fillStyle = fill; c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, r); c.fill(); c.restore(); }
  /** A mark with light round it, on the schemes that have light in them. */
  lit(blur: number, f: () => void, color = this.s.accent) { const c = this.c; c.save(); if (this.dark) { const k = c.getTransform().a; c.shadowColor = color; c.shadowBlur = blur * k; } f(); c.restore(); }
  ramp(x0: number, y0: number, x1: number, y1: number, ...colors: string[]) { const g = this.c.createLinearGradient(x0, y0, x1, y1); colors.forEach((k, i) => g.addColorStop(i / (colors.length - 1), k)); return g; }
  glowRamp(x: number, y: number, r0: number, r1: number, ...colors: string[]) { const g = this.c.createRadialGradient(x, y, r0, x, y, r1); colors.forEach((k, i) => g.addColorStop(i / (colors.length - 1), k)); return g; }
}

// ---------------------------------------------------------------- contrast

const chan = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const lum = (r: number, g: number, b: number) => 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
export const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
export const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

let probe: CanvasRenderingContext2D | undefined;
/** How much of the ground colour has to be laid over a box before words in `ink` read at `want` to 1. */
export function veilFor(c: CanvasRenderingContext2D, b: Box, ink: string, ground: string, want: number) {
  if (!probe) { const el = document.createElement('canvas'); el.width = 40; el.height = 40; probe = el.getContext('2d', { willReadFrequently: true })!; }
  const k = c.getTransform().a, W = c.canvas.width, H = c.canvas.height;
  const x = Math.max(0, b.x * k), y = Math.max(0, b.y * k), w = Math.min(W - x, b.w * k), h = Math.min(H - y, b.h * k);
  if (w < 1 || h < 1) return 0;
  probe.clearRect(0, 0, 40, 40); probe.drawImage(c.canvas, x, y, w, h, 0, 0, 40, 40);
  const d = probe.getImageData(0, 0, 40, 40).data, g = rgbOf(ground), li = lum(...rgbOf(ink));
  let need = 0;
  for (let i = 0; i < d.length; i += 4) {
    let a = 0; while (a < 0.96 && ratio(li, lum(d[i] + (g[0] - d[i]) * a, d[i + 1] + (g[1] - d[i + 1]) * a, d[i + 2] + (g[2] - d[i + 2]) * a)) < want) a += 0.04;
    need = Math.max(need, a);
  }
  return need;
}
