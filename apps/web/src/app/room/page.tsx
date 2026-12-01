'use client';
import { EVENTS } from '@anime-rank/shared';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef } from 'react';
import { Lobby } from '@/components/Lobby';
import { Match } from '@/components/Match';
import { Results } from '@/components/Results';
import { errorMessage } from '@/lib/labels';
import { useGame } from '@/stores/game';

const Loading = () => <main className="grid min-h-screen place-items-center"><p className="panel px-6 py-4 font-display text-xl" aria-live="polite">Entrando na sala…</p></main>;

function Room({ target }: { target: string }) {
  const router = useRouter();
  const { hydrated, session, status, room, request } = useGame();
  const attempted = useRef(false);
  const wasInRoom = useRef(false);

  // Link de convite aberto sem sessão: guarda o código e volta para a sala depois do login.
  useEffect(() => { if (hydrated && !session) router.replace(`/?sala=${encodeURIComponent(target)}`); }, [hydrated, session, router, target]);

  // Entrada por link/código: o servidor decide se pode entrar (reconexão incluída).
  // Só tenta UMA vez, e nunca depois de já ter estado na sala: quem clicou em "Sair"
  // fica com room = null por um instante antes de voltar ao início, e não pode ser recolocado na sala.
  useEffect(() => {
    if (room?.code === target) { attempted.current = true; wasInRoom.current = true; return; }
    if (!target || !session || status !== 'connected' || wasInRoom.current || attempted.current) return;
    attempted.current = true;
    void request(EVENTS.roomJoin, { code: target }).then((ack) => {
      if (!ack.ok) { useGame.setState({ notice: errorMessage(ack.error) }); router.replace('/'); }
    });
  }, [session, status, room?.code, target, request, router]);

  useEffect(() => {
    if (room?.code === target) wasInRoom.current = true;
    else if (!room && wasInRoom.current) router.replace('/');
  }, [room, target, router]);

  if (!room || room.code !== target) return <Loading />;
  if (room.phase === 'lobby') return <Lobby room={room} />;
  if (room.phase === 'playing' || !room.result) return <Match room={room} />;
  return <Results room={room} />;
}

function RoomFromQuery() {
  const target = (useSearchParams().get('code') ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12);
  return <Room key={target} target={target} />; // trocar de sala recria o estado de entrada
}

export default function RoomPage() {
  return <Suspense fallback={<Loading />}><RoomFromQuery /></Suspense>;
}
