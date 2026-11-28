'use client';
import { useEffect, useState } from 'react';
import { fmtClock, remainingSeconds } from '@/lib/time';
import { useGame } from '@/stores/game';

/** `cap`: tempo da rodada. Durante contagem/roleta o relógio fica parado no valor cheio. */
export function Countdown({ endsAt, cap = null }: { endsAt: number | null; cap?: number | null }) {
  const offset = useGame((s) => s.serverOffset);
  const clamp = (v: number | null) => (v === null || cap === null ? v : Math.min(v, cap));
  const [left, setLeft] = useState<number | null>(() => clamp(remainingSeconds(endsAt, offset)));
  useEffect(() => {
    const tick = () => setLeft(clamp(remainingSeconds(endsAt, offset)));
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt, offset, cap]);
  if (left === null) return <span className="pill text-2xl sm:text-3xl">∞</span>;
  return (
    <span role="timer" aria-label={`${left} segundos restantes`} className={`pill ${left <= 5 ? 'border-danger text-danger' : ''}`}>
      {fmtClock(left).padStart(5, '0')}s
    </span>
  );
}
