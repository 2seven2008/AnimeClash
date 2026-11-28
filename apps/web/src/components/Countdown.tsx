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
  if (left === null) return <span className="text-sm font-bold text-ink/60">Sem limite de tempo</span>;
  return (
    <span role="timer" aria-label={`${left} segundos restantes`} className={`font-display text-3xl tabular-nums ${left <= 5 ? 'text-danger' : ''}`}>
      {fmtClock(left)}
    </span>
  );
}
