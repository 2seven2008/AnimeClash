'use client';
import { useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';

export function CountUp({ to, ms = 650, decimals = 0 }: { to: number; ms?: number; decimals?: number }) {
  const reduce = useReducedMotion();
  const [v, setV] = useState(reduce ? to : 0);
  useEffect(() => {
    if (reduce) { setV(to); return; }
    let raf = 0; const t0 = performance.now();
    const step = (t: number) => { const p = Math.min(1, (t - t0) / ms); setV(to * (1 - Math.pow(1 - p, 3))); if (p < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms, reduce]);
  return <span className="tabular-nums">{v.toFixed(decimals)}</span>;
}
