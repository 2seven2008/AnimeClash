'use client';
import { EVENTS } from '@anime-rank/shared';
import { motion, useReducedMotion } from 'framer-motion';
import { useState } from 'react';
import Link from 'next/link';
import { roleOf } from '@/lib/api';
import { errorMessage } from '@/lib/labels';
import { useGame } from '@/stores/game';
import { HowToPlay } from './HowToPlay';
import { InfoPanels, InfoTab } from './InfoPanels';
import { Icon, IconName } from './ui/Icon';
import { Sheet } from './ui/Sheet';

type Panel = null | 'code' | 'help' | InfoTab;

/** Entrada escalonada dos botões do menu. */
const item = (i: number, reduce: boolean | null) => ({
  initial: reduce ? false : { opacity: 0, y: 24, scale: 0.9 },
  animate: { opacity: 1, y: 0, scale: 1 },
  transition: { type: 'spring' as const, stiffness: 420, damping: 24, delay: reduce ? 0 : 0.08 + i * 0.07 },
});

function Tile({ icon, label, onClick, color = 'g-dark', i }: { icon: IconName; label: string; onClick: () => void; color?: string; i: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.button {...item(i, reduce)} onClick={onClick} className={`btn-game ${color} h-20 flex-col gap-1 px-2 text-[11px] short:h-14 short:flex-row short:text-xs sm:h-24 sm:text-xs`}>
      <Icon name={icon} className="h-7 w-7 short:h-5 short:w-5" />{label}
    </motion.button>
  );
}

/** Menu principal (logado): botões grandes estilo jogo + gavetas para o resto. */
export function HomeMenu() {
  const { request, queued, setQueued, status, session, logout } = useGame();
  const reduce = useReducedMotion();
  const [panel, setPanel] = useState<Panel>(null);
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
  const close = () => setPanel(null);
  const nick = session?.user.nickname ?? '';

  return (
    <>
      {/* barra do jogador */}
      <div className="flex items-center justify-between gap-3">
        <button onClick={() => setPanel('profile')} className="flex min-w-0 items-center gap-2 rounded-full bg-black/60 py-1 pl-1 pr-4 ring-1 ring-white/15 hover:ring-white/40">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-marker text-lg font-black text-table">{nick.slice(0, 1).toUpperCase()}</span>
          <span className="truncate text-sm font-extrabold">{nick}</span>
        </button>
        <div className="flex shrink-0 gap-2">
          {roleOf(session?.accessToken) === 'admin' && (
            <Link href="/admin" aria-label="Painel admin" title="Painel admin" className="rounded-full bg-marker p-2.5 text-table ring-1 ring-white/15 hover:brightness-110"><Icon name="gear" className="h-5 w-5" /></Link>
          )}
          <button onClick={() => setPanel('help')} aria-label="Como jogar" className="rounded-full bg-black/60 p-2.5 ring-1 ring-white/15 hover:ring-white/40"><Icon name="help" className="h-5 w-5" /></button>
          <button onClick={logout} aria-label="Sair" className="rounded-full bg-black/60 p-2.5 ring-1 ring-white/15 hover:ring-white/40"><Icon name="logout" className="h-5 w-5" /></button>
        </div>
      </div>

      <nav aria-label="Menu principal" className="flex flex-col gap-4 short:gap-2.5">
        <motion.button {...item(0, reduce)} className="btn-game g-yellow h-20 text-3xl short:h-14 short:text-2xl sm:h-24 sm:text-4xl" disabled={offline || busy}
          onClick={() => run(EVENTS.queueJoin, undefined, () => setQueued(true))}>
          <Icon name="play" filled className="h-8 w-8 sm:h-10 sm:w-10" />Jogar
        </motion.button>
        <div className="grid grid-cols-2 gap-4 short:gap-2.5">
          <motion.button {...item(1, reduce)} className="btn-game g-blue h-16 text-sm short:h-12 sm:text-lg" disabled={offline || busy}
            onClick={() => run(EVENTS.roomCreate, { maxPlayers: 4, roundSeconds: 30 })}>
            <Icon name="users" />Criar sala
          </motion.button>
          <motion.button {...item(2, reduce)} className="btn-game g-green h-16 text-sm short:h-12 sm:text-lg" disabled={offline || busy} onClick={() => { setError(null); setPanel('code'); }}>
            <Icon name="key" />Código
          </motion.button>
        </div>
        <div className="grid grid-cols-3 gap-3 short:gap-2">
          <Tile i={3} icon="user" label="Perfil" onClick={() => setPanel('profile')} />
          <Tile i={4} icon="clock" label="Histórico" onClick={() => setPanel('history')} />
          <Tile i={5} icon="trophy" label="Ranking" color="g-purple" onClick={() => setPanel('ranking')} />
        </div>
        <p className="min-h-5 text-center text-sm font-bold text-danger" role="alert">{error ?? (offline ? 'Conectando ao servidor…' : '')}</p>
      </nav>

      {/* procurando partida: tela cheia */}
      {queued && (
        <motion.div className="fixed inset-0 z-30 flex flex-col items-center justify-center gap-6 bg-black/85 p-6 text-center backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} aria-live="polite">
          <motion.span className="vs-text text-8xl sm:text-9xl" animate={reduce ? undefined : { scale: [1, 1.12, 1], rotate: [-6, 4, -6] }} transition={{ duration: 1.4, repeat: Infinity }}>VS</motion.span>
          <p className="text-2xl font-black uppercase italic sm:text-3xl">Procurando adversário…</p>
          <p className="max-w-xs text-sm text-ink/70">Assim que alguém entrar na fila, a partida começa sozinha.</p>
          <button className="btn-game g-red h-14 px-8 text-lg" onClick={() => run(EVENTS.queueLeave, undefined, () => setQueued(false))}>Cancelar</button>
        </motion.div>
      )}

      <Sheet open={panel === 'code'} onClose={close} title="Entrar com código">
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (code.trim()) void run(EVENTS.roomJoin, { code: code.trim() }); }}>
          <p className="text-sm text-ink/75">Peça o código de 6 letras para quem criou a sala, ou abra o link de convite.</p>
          <label className="sr-only" htmlFor="code">Código da sala</label>
          <input id="code" autoFocus autoComplete="off" inputMode="text" className="field h-16 text-center text-3xl font-black uppercase tracking-[0.3em]" placeholder="ABC123" maxLength={12}
            value={code} onChange={(e) => setCode(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase())} />
          <p className="min-h-5 text-center text-sm font-bold text-danger" role="alert">{error}</p>
          <button className="btn-game g-green h-14 text-lg" disabled={offline || busy || !code.trim()}>Entrar na sala</button>
        </form>
      </Sheet>
      <Sheet open={panel === 'help'} onClose={close} title="Como jogar"><HowToPlay /></Sheet>
      <Sheet open={panel === 'profile' || panel === 'history' || panel === 'ranking'} onClose={close} title="Estatísticas">
        {(panel === 'profile' || panel === 'history' || panel === 'ranking') && <InfoPanels initial={panel} />}
      </Sheet>
    </>
  );
}
