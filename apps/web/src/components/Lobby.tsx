'use client';
import { EVENTS, RoomView } from '@anime-rank/shared';
import { motion, useReducedMotion } from 'framer-motion';
import { useState } from 'react';
import { errorMessage } from '@/lib/labels';
import { roomPath } from '@/lib/routes';
import { useGame } from '@/stores/game';
import { Avatar } from './Avatar';
import { Logo } from './Logo';
import { Icon } from './ui/Icon';

const TIMERS: { label: string; value: number | null }[] = [
  { label: 'Sem limite', value: null }, { label: '15 s', value: 15 }, { label: '30 s', value: 30 }, { label: '60 s', value: 60 },
];

export function Lobby({ room }: { room: RoomView }) {
  const request = useGame((s) => s.request);
  const reduce = useReducedMotion();
  const isHost = room.hostId === room.me.id;
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const run = async (event: string, payload?: unknown) => {
    setError(null);
    const ack = await request(event, payload);
    if (!ack.ok) setError(errorMessage(ack.error));
  };
  const link = typeof window === 'undefined' ? '' : `${window.location.origin}${roomPath(room.code)}`;
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  async function invite() {
    try {
      if (canShare) { await navigator.share({ title: 'Anime Clash', text: `Entra na minha sala do Anime Clash! Código ${room.code}`, url: link }); return; }
      await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800);
    } catch (e) { if ((e as Error)?.name !== 'AbortError') setError('Não foi possível compartilhar. Mande o código manualmente.'); }
  }
  const slots = Array.from({ length: room.settings.maxPlayers }, (_, i) => room.players[i] ?? null);
  const ready = room.players.length >= 2;

  return (
    <main className="safe-x mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-5 pb-36 pt-4 short:pb-28 sm:pt-8">
      <header className="flex items-center justify-between gap-3">
        <button onClick={() => run(EVENTS.roomLeave)} className="flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-2 text-xs font-black uppercase ring-1 ring-white/15 hover:ring-white/40">
          <Icon name="logout" className="h-4 w-4 rotate-180" />Sair
        </button>
        <Logo size="sm" />
      </header>

      <section className="panel flex flex-col items-center gap-3 p-5 text-center short:flex-row short:justify-between short:p-4 short:text-left" aria-label="Código da sala">
        <div>
          <p className="text-xs font-black uppercase tracking-widest text-ink/60">Código da sala</p>
          <p className="text-5xl font-black tracking-[0.15em] sm:text-7xl short:text-4xl" aria-label={room.code.split('').join(' ')}>{room.code}</p>
        </div>
        <button type="button" onClick={invite} className="btn-game g-blue h-12 text-sm">
          <Icon name="link" className="h-5 w-5" />{copied ? 'Link copiado!' : canShare ? 'Convidar amigos' : 'Copiar convite'}
        </button>
      </section>

      <section aria-label="Jogadores">
        <h2 className="mb-3 text-xl font-black uppercase italic">Jogadores <span className="text-marker">{room.players.length}/{room.settings.maxPlayers}</span></h2>
        <ul className="grid grid-cols-2 gap-2 sm:gap-3 short:grid-cols-4">
          {slots.map((p, i) => (
            <motion.li key={p?.id ?? `empty-${i}`} initial={reduce || !p ? false : { scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              className={`flex min-w-0 items-center justify-between gap-2 rounded-2xl p-2.5 ${p ? 'bg-panel2/90 ring-1 ring-white/15' : 'border-2 border-dashed border-white/15'}`}>
              {p ? (
                <>
                  <span className="flex min-w-0 items-center gap-2">
                    <Avatar name={p.nickname} size={34} muted={!p.connected} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-extrabold">{p.nickname}</span>
                      <span className="block text-[10px] font-black uppercase text-ink/55">{p.isHost ? '★ anfitrião' : p.id === room.me.id ? 'você' : p.connected ? 'pronto' : 'offline'}</span>
                    </span>
                  </span>
                  {isHost && p.id !== room.me.id && (
                    <button className="shrink-0 rounded-full bg-white/10 p-1.5 hover:bg-danger" onClick={() => run(EVENTS.roomKick, { playerId: p.id })} aria-label={`Remover ${p.nickname}`}>
                      <Icon name="close" className="h-4 w-4" />
                    </button>
                  )}
                </>
              ) : <span className="w-full py-2 text-center text-xs font-bold text-ink/40">Esperando…</span>}
            </motion.li>
          ))}
        </ul>
      </section>

      <section className="panel grid grid-cols-2 gap-3 p-4" aria-label="Configurações">
        <label className="flex min-w-0 flex-col gap-1 text-xs font-black uppercase text-ink/70">Jogadores
          <select className="field py-2.5" disabled={!isHost} value={room.settings.maxPlayers}
            onChange={(e) => run(EVENTS.roomSettings, { maxPlayers: Number(e.target.value), roundSeconds: room.settings.roundSeconds })}>
            {[2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n} disabled={n < room.players.length}>{n}</option>)}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-xs font-black uppercase text-ink/70">Tempo por rodada
          <select className="field py-2.5" disabled={!isHost} value={room.settings.roundSeconds ?? ''}
            onChange={(e) => run(EVENTS.roomSettings, { maxPlayers: room.settings.maxPlayers, roundSeconds: e.target.value === '' ? null : Number(e.target.value) })}>
            {TIMERS.map((t) => <option key={t.label} value={t.value ?? ''}>{t.label}</option>)}
          </select>
        </label>
        {!isHost && <p className="col-span-2 text-xs text-ink/60">Só o anfitrião altera as configurações.</p>}
      </section>

      {/* barra de ação fixa no rodapé (alcançável com o polegar) */}
      <div className="safe-x safe-b fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black via-black/90 to-transparent pt-8">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-2">
          <p className="min-h-5 text-center text-sm font-bold text-danger" role="alert">{error}</p>
          {isHost ? (
            <div className="flex gap-3">
              <button className="btn-game g-yellow h-16 flex-1 text-2xl short:h-12 short:text-xl" onClick={() => run(EVENTS.roomStart)} disabled={!ready}>
                <Icon name="play" filled className="h-7 w-7" />{ready ? 'Iniciar' : 'Esperando jogadores'}
              </button>
              <button className="btn-game g-dark h-16 w-16 px-0 short:h-12 short:w-12" onClick={() => run(EVENTS.roomClose)} aria-label="Encerrar sala" title="Encerrar sala">
                <Icon name="close" />
              </button>
            </div>
          ) : (
            <p className="rounded-2xl bg-panel2 py-4 text-center font-black uppercase italic text-ink/80" aria-live="polite">Aguardando o anfitrião iniciar…</p>
          )}
        </div>
      </div>
    </main>
  );
}
