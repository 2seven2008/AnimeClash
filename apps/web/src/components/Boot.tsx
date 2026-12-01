'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { StatusBar } from './Toast';
import { roomPath } from '@/lib/routes';
import { useGame } from '@/stores/game';

/** Hidrata a sessão, conecta o socket e leva o jogador à sala ativa (inclusive após recarregar). */
export function Boot() {
  const { hydrated, session, room, hydrate, connect } = useGame();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => { hydrate(); }, [hydrate]);
  useEffect(() => { if (hydrated && session) connect(); }, [hydrated, session, connect]);
  // O painel admin é exceção: estar numa sala não pode impedir de abrir /admin.
  useEffect(() => {
    // Lê a query direto (useSearchParams no layout exigiria Suspense em todo o site).
    const onRoom = pathname === '/room' && new URLSearchParams(window.location.search).get('code')?.toUpperCase() === room?.code;
    if (room && !onRoom && !pathname.startsWith('/admin')) router.replace(roomPath(room.code));
  }, [room, pathname, router]);
  return <StatusBar />;
}
