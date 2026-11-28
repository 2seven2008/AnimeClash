'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { StatusBar } from './Toast';
import { useGame } from '@/stores/game';

/** Hidrata a sessão, conecta o socket e leva o jogador à sala ativa (inclusive após recarregar). */
export function Boot() {
  const { hydrated, session, room, hydrate, connect } = useGame();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => { hydrate(); }, [hydrate]);
  useEffect(() => { if (hydrated && session) connect(); }, [hydrated, session, connect]);
  useEffect(() => { if (room && pathname !== `/room/${room.code}`) router.replace(`/room/${room.code}`); }, [room, pathname, router]);
  return <StatusBar />;
}
