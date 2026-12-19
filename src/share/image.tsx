import type { ReactNode } from 'react';
import { toBlob } from 'html-to-image';

export const W = 360, H = 640;

export function Scaled({ scale, children }: { scale: number; children: ReactNode }) {
  return (
    <div className="scaled" style={{ width: W * scale, height: H * scale }}>
      <div style={{ transform: `scale(${scale})`, transformOrigin: '0 0', width: W, height: H }}>{children}</div>
    </div>
  );
}

// The image is drawn from a copy, and text inside an SVG loses its stylesheet there. Write it on the element first.
function holdSvgText(node: HTMLElement) {
  for (const t of node.querySelectorAll<SVGElement>('svg text')) {
    const c = getComputedStyle(t);
    for (const k of ['fill', 'font-family', 'font-size', 'font-weight', 'letter-spacing', 'font-variant-numeric']) t.style.setProperty(k, c.getPropertyValue(k));
  }
}

export async function cardBlob(node: HTMLElement) {
  holdSvgText(node);
  const blob = await toBlob(node, { pixelRatio: 3, cacheBust: true, width: W, height: H });
  if (!blob) throw new Error('Could not draw the card');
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
