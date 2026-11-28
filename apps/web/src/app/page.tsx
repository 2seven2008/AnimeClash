'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import { AuthPanel } from '@/components/AuthPanel';
import { CardBack } from '@/components/CharacterCard';
import { HomeMenu } from '@/components/HomeMenu';
import { InfoPanels } from '@/components/InfoPanels';
import { Logo } from '@/components/Logo';
import { useGame } from '@/stores/game';

/** Código vindo de um link de convite (/?sala=CODIGO), já higienizado. */
function useInviteCode(): string | null {
  const raw = useSearchParams().get('sala');
  const code = raw?.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12);
  return code || null;
}

function Panel() {
  const { hydrated, session } = useGame();
  const invite = useInviteCode();
  const router = useRouter();
  useEffect(() => { if (hydrated && session && invite) router.replace(`/room/${invite}`); }, [hydrated, session, invite, router]);

  if (!hydrated) return <div className="panel h-64 animate-pulse" aria-label="Carregando" />;
  if (session) return <><HomeMenu /><InfoPanels /></>;
  return (
    <>
      {invite && <p className="panel px-6 py-4 font-bold">Você foi convidado para a sala <span className="font-display tracking-widest">{invite}</span>. Entre para jogar.</p>}
      <AuthPanel />
    </>
  );
}

export default function Home() {
  return (
    <main className="mx-auto grid min-h-screen max-w-6xl content-center gap-10 px-4 py-12 lg:grid-cols-[1.1fr_1fr]">
      <div className="flex flex-col gap-8">
        <Logo />
        <h1 className="text-outline max-w-xl text-2xl font-black uppercase leading-tight sm:text-4xl">Receba um personagem. Escolha o atributo. <span className="text-marker">Só no fim os números aparecem.</span></h1>
        <p className="max-w-lg text-lg text-ink/80">Cada jogador recebe cinco personagens de anime sorteados e decide, pelo que sabe da história deles, se cada um entra em Força, Velocidade, Resistência, Inteligência ou Habilidade. A maior média vence.</p>
        <div className="hidden items-center gap-3 sm:flex" aria-hidden>
          <CardBack small tilt={-8} /><span className="vs-text text-6xl">VS</span><CardBack small tilt={8} />
        </div>
      </div>
      <div className="flex flex-col gap-6">
        <Suspense fallback={<div className="panel h-64 animate-pulse" aria-label="Carregando" />}><Panel /></Suspense>
      </div>
    </main>
  );
}
