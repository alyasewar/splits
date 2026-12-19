import { useEffect, useRef } from 'react';
import { paintBackground, type Scheme } from './shader';

/** A chip cut from the real thing. */
export function Swatch({ scheme }: { scheme: Scheme }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { paintBackground(ref.current!.getContext('2d')!, scheme, -20, 0, 150, 210, 1); }, [scheme]);
  return <canvas ref={ref} width={112} height={112} aria-hidden />;
}
