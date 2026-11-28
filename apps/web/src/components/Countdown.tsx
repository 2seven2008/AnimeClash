'use client';
import { useEffect, useState } from 'react';
import { fmtClock, remainingSeconds } from '@/lib/time';
import { useGame } from '@/stores/game';

export function Countdown({ endsAt }: { endsAt: number | null }) {
  const offset = useGame((s) => s.serverOffset);
  const [left, setLeft] = useState<number | null>(() => remainingSeconds(endsAt, offset));
  useEffect(() => {
    const tick = () => setLeft(remainingSeconds(endsAt, offset));
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [endsAt, offset]);
  if (left === null) return <span className="pill text-2xl sm:text-3xl">∞</span>;
  return (
    <span role="timer" aria-label={`${left} segundos restantes`} className={`pill ${left <= 5 ? 'border-danger text-danger' : ''}`}>
      {fmtClock(left).padStart(5, '0')}s
    </span>
  );
}
