// Small pictures for "that's 28 marathons". Each is drawn once into a sprite, with
// its details cut out so the background shows through, then stamped many times.

type Draw = (c: CanvasRenderingContext2D, cut: (f: () => void) => void) => void;
const dot = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const poly = (c: CanvasRenderingContext2D, pts: number[]) => { c.beginPath(); for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); c.fill(); };
const box = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[]) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };

// Everything sits in a 100 × 100 box.
const ICONS: Record<string, Draw> = {
  pizza: (c, cut) => {
    c.beginPath(); c.moveTo(50, 95); c.lineTo(12, 26); c.quadraticCurveTo(50, 8, 88, 26); c.closePath(); c.fill();
    c.lineWidth = 13; c.lineCap = 'round'; c.beginPath(); c.moveTo(13, 20); c.quadraticCurveTo(50, 1, 87, 20); c.stroke();
    cut(() => { c.lineWidth = 4; c.beginPath(); c.moveTo(17, 32); c.quadraticCurveTo(50, 16, 83, 32); c.stroke(); dot(c, 40, 42, 8); dot(c, 62, 46, 7); dot(c, 50, 66, 7); });
  },
  burger: (c, cut) => {
    box(c, 8, 12, 84, 34, [38, 38, 6, 6]); box(c, 4, 52, 92, 14, 7); box(c, 8, 72, 84, 18, [5, 5, 14, 14]);
    cut(() => { for (const [x, y] of [[34, 26], [50, 20], [66, 27]]) { c.beginPath(); c.ellipse(x, y, 4.5, 2.6, 0.3, 0, 7); c.fill(); } });
  },
  doughnut: (c, cut) => { dot(c, 50, 50, 45); cut(() => { dot(c, 50, 50, 15); c.lineWidth = 5; c.lineCap = 'round'; for (let i = 0; i < 9; i++) { const a = i * 0.7, r = i % 2 ? 26 : 34, x = 50 + r * Math.cos(a), y = 50 + r * Math.sin(a); c.beginPath(); c.moveTo(x - 3, y - 2); c.lineTo(x + 3, y + 3); c.stroke(); } }); },
  banana: (c) => { c.beginPath(); c.moveTo(22, 8); c.quadraticCurveTo(22, 66, 88, 70); c.quadraticCurveTo(94, 76, 88, 82); c.quadraticCurveTo(40, 100, 14, 56); c.quadraticCurveTo(4, 32, 12, 10); c.closePath(); c.fill(); },
  tea: (c, cut) => {
    poly(c, [18, 30, 82, 30, 73, 96, 27, 96]); box(c, 12, 20, 76, 12, 5); c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(54, 20); c.lineTo(62, 3); c.stroke();
    cut(() => { for (const [x, y] of [[36, 86], [50, 87], [64, 86], [42, 74], [57, 74], [49, 62]]) dot(c, x, y, 5); c.fillRect(18, 33, 64, 3); });
  },
  track: (c) => { c.lineWidth = 7; for (const k of [0, 13, 26]) { c.beginPath(); c.roundRect(6 + k, 20 + k, 88 - 2 * k, 60 - 2 * k, 30 - k); c.stroke(); } },
  medal: (c, cut) => { poly(c, [22, 4, 42, 4, 58, 40, 44, 48]); poly(c, [78, 4, 58, 4, 42, 40, 56, 48]); dot(c, 50, 68, 29); cut(() => { c.lineWidth = 4; c.beginPath(); c.arc(50, 68, 20, 0, 7); c.stroke(); }); },
  pin: (c, cut) => { c.beginPath(); c.moveTo(50, 97); c.bezierCurveTo(10, 55, 16, 4, 50, 4); c.bezierCurveTo(84, 4, 90, 55, 50, 97); c.fill(); cut(() => dot(c, 50, 38, 13)); },
  mountain: (c, cut) => { poly(c, [2, 90, 42, 10, 60, 46, 68, 34, 98, 90]); cut(() => { c.lineWidth = 5; c.lineJoin = 'round'; c.beginPath(); c.moveTo(24, 47); c.lineTo(36, 40); c.lineTo(44, 50); c.lineTo(60, 46); c.stroke(); }); },
  burj: (c) => { poly(c, [49.2, 0, 50.8, 0, 52.5, 26, 47.5, 26]); box(c, 46, 22, 8, 77, 1); box(c, 41, 40, 6, 59, 1); box(c, 53, 33, 6, 66, 1); box(c, 36, 60, 6, 39, 1); box(c, 58, 52, 6, 47, 1); box(c, 31, 78, 6, 21, 1); box(c, 63, 72, 6, 27, 1); },
  eiffel: (c, cut) => { c.beginPath(); c.moveTo(48, 2); c.lineTo(52, 2); c.quadraticCurveTo(56, 64, 84, 97); c.lineTo(16, 97); c.quadraticCurveTo(44, 64, 48, 2); c.fill(); cut(() => { c.beginPath(); c.moveTo(32, 98); c.quadraticCurveTo(50, 62, 68, 98); c.fill(); c.fillRect(30, 66, 40, 4); c.fillRect(38, 42, 24, 3); }); },
};

const sprites = new Map<string, HTMLCanvasElement>();
export function icon(name: string, color: string, size: number) {
  const px = Math.min(512, Math.max(24, Math.ceil(size / 16) * 16)), key = `${name}${color}${px}`;
  let el = sprites.get(key);
  if (!el) {
    el = document.createElement('canvas'); el.width = el.height = px;
    const c = el.getContext('2d')!;
    c.scale(px / 100, px / 100); c.fillStyle = c.strokeStyle = color;
    ICONS[name](c, (f) => { c.globalCompositeOperation = 'destination-out'; f(); c.globalCompositeOperation = 'source-over'; });
    sprites.set(key, el);
  }
  return el;
}
