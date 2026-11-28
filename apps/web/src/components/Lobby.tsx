'use client';
import { EVENTS, RoomView } from '@anime-rank/shared';
import { useState } from 'react';
import { errorMessage } from '@/lib/labels';
import { useGame } from '@/stores/game';
import { Avatar } from './Avatar';
import { Logo } from './Logo';

const TIMERS: { label: string; value: number | null }[] = [
  { label: 'Sem limite', value: null }, { label: '15 s', value: 15 }, { label: '30 s', value: 30 }, { label: '60 s', value: 60 },
];

export function Lobby({ room }: { room: RoomView }) {
  const request = useGame((s) => s.request);
  const isHost = room.hostId === room.me.id;
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const run = async (event: string, payload?: unknown) => {
    setError(null);
    const ack = await request(event, payload);
    if (!ack.ok) setError(errorMessage(ack.error));
  };
  const link = typeof window === 'undefined' ? '' : `${window.location.origin}/room/${room.code}`;
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { setError('Não foi possível copiar. Compartilhe o código manualmente.'); } };
  const slots = Array.from({ length: room.settings.maxPlayers }, (_, i) => room.players[i] ?? null);

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-6 px-4 py-8">
      <Logo size="sm" />
      <section className="panel relative overflow-hidden p-6 text-center" aria-label="Código da sala">
        <p className="text-sm font-bold text-ink/70">Código da sala</p>
        <p className="font-display text-6xl tracking-[0.15em] sm:text-8xl" aria-label={room.code.split('').join(' ')}>{room.code}</p>
        <button type="button" onClick={copy} className="btn-ghost mt-3">{copied ? 'Link copiado' : 'Copiar link de convite'}</button>
      </section>

      <section aria-label="Jogadores">
        <h2 className="mb-3 font-display text-2xl">Jogadores ({room.players.length}/{room.settings.maxPlayers})</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {slots.map((p, i) => (
            <li key={p?.id ?? `empty-${i}`} className={`panel flex items-center justify-between gap-3 p-3 ${p ? '' : 'border-dashed bg-transparent shadow-none'}`}>
              {p ? (
                <>
                  <span className="flex min-w-0 items-center gap-3"><Avatar name={p.nickname} muted={!p.connected} /><span className="truncate font-bold">{p.nickname}{p.id === room.me.id ? ' (você)' : ''}{p.isHost ? ' ★' : ''}</span></span>
                  {isHost && p.id !== room.me.id && <button className="btn-ghost px-3 py-1 text-sm" onClick={() => run(EVENTS.roomKick, { playerId: p.id })} aria-label={`Remover ${p.nickname}`}>Remover</button>}
                </>
              ) : <span className="text-sm text-ink/50">Vaga aberta</span>}
            </li>
          ))}
        </ul>
      </section>

      <section className="panel grid gap-4 p-5 sm:grid-cols-2" aria-label="Configurações">
        <label className="flex flex-col gap-1 text-sm font-bold">Máximo de jogadores
          <select className="field" disabled={!isHost} value={room.settings.maxPlayers}
            onChange={(e) => run(EVENTS.roomSettings, { maxPlayers: Number(e.target.value), roundSeconds: room.settings.roundSeconds })}>
            {[2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n} disabled={n < room.players.length}>{n}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold">Tempo por rodada
          <select className="field" disabled={!isHost} value={room.settings.roundSeconds ?? ''}
            onChange={(e) => run(EVENTS.roomSettings, { maxPlayers: room.settings.maxPlayers, roundSeconds: e.target.value === '' ? null : Number(e.target.value) })}>
            {TIMERS.map((t) => <option key={t.label} value={t.value ?? ''}>{t.label}</option>)}
          </select>
        </label>
        <p className="text-xs text-ink/65 sm:col-span-2">Cada jogador recebe 5 personagens, um por rodada, e preenche os 5 atributos. {isHost ? '' : 'Só o anfitrião altera as configurações.'}</p>
      </section>

      <p className="min-h-5 text-center text-sm font-bold text-danger" role="alert">{error}</p>
      <div className="flex flex-wrap justify-center gap-3">
        {isHost
          ? <button className="btn-primary text-lg" onClick={() => run(EVENTS.roomStart)} disabled={room.players.length < 2}>{room.players.length < 2 ? 'Aguardando jogadores' : 'Iniciar partida'}</button>
          : <p className="panel bg-panel2 px-5 py-3 font-bold" aria-live="polite">Aguardando o anfitrião iniciar…</p>}
        <button className="btn-ghost" onClick={() => run(EVENTS.roomLeave)}>Sair da sala</button>
        {isHost && <button className="btn-ghost" onClick={() => run(EVENTS.roomClose)}>Encerrar sala</button>}
      </div>
    </main>
  );
}
