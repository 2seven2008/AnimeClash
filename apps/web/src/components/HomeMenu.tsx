'use client';
import { EVENTS } from '@anime-rank/shared';
import { useState } from 'react';
import { errorMessage } from '@/lib/labels';
import { useGame } from '@/stores/game';

export function HomeMenu() {
  const { request, queued, setQueued, status, session, logout } = useGame();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const offline = status !== 'connected';

  async function run(event: string, payload?: unknown, after?: () => void) {
    setBusy(true); setError(null);
    const ack = await request(event, payload);
    setBusy(false);
    if (!ack.ok) setError(errorMessage(ack.error)); else after?.();
  }

  return (
    <section className="panel flex flex-col gap-4 p-6" aria-label="Menu principal">
      <div className="flex items-center justify-between gap-3">
        <p className="font-bold">Olá, {session?.user.nickname}</p>
        <button className="text-sm font-bold underline" onClick={logout}>Sair</button>
      </div>

      {queued ? (
        <div className="flex flex-col items-center gap-3 py-4 text-center" aria-live="polite">
          <p className="font-display text-2xl">Procurando adversário…</p>
          <p className="text-sm text-ink/70">Assim que houver alguém, a partida começa sozinha.</p>
          <button className="btn-ghost" onClick={() => run(EVENTS.queueLeave, undefined, () => setQueued(false))}>Cancelar busca</button>
        </div>
      ) : (
        <>
          <button className="btn-primary text-lg" disabled={offline || busy} onClick={() => run(EVENTS.queueJoin, undefined, () => setQueued(true))}>Jogar online</button>
          <button className="btn-ghost" disabled={offline || busy} onClick={() => run(EVENTS.roomCreate, { maxPlayers: 4, roundSeconds: null })}>Criar sala para amigos</button>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (code.trim()) void run(EVENTS.roomJoin, { code: code.trim() }); }}>
            <label className="sr-only" htmlFor="code">Código da sala</label>
            <input id="code" className="field uppercase tracking-widest" placeholder="Código da sala" maxLength={12} value={code} onChange={(e) => setCode(e.target.value.replace(/[^A-Za-z0-9]/g, ''))} />
            <button className="btn-ghost" disabled={offline || busy || !code.trim()}>Entrar</button>
          </form>
        </>
      )}
      <p className="min-h-5 text-sm font-bold text-danger" role="alert">{error ?? (offline ? 'Conectando ao servidor…' : '')}</p>
    </section>
  );
}
