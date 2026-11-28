'use client';
import { useEffect, useState } from 'react';
import { useGame } from '@/stores/game';

/** "Agora" no relógio do servidor, atualizado a cada `everyMs`. */
export function useServerNow(everyMs = 100): number {
  const offset = useGame((s) => s.serverOffset);
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const tick = () => setNow(Date.now() + offset);
    tick();
    const id = setInterval(tick, everyMs);
    return () => clearInterval(id);
  }, [offset, everyMs]);
  return now;
}
