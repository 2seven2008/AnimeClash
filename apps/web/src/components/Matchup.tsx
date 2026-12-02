'use client';
import { PlayerView } from '@anime-rank/shared';
import { motion, useReducedMotion } from 'framer-motion';
import { Fragment } from 'react';
import { Avatar } from './Avatar';

/**
 * Tela "partida encontrada": um quadrado por jogador com um X entre eles (1x1, 1x1x1, 1x1x1x1…).
 * Aparece durante a contagem antes da 1ª rodada, então não atrasa a partida.
 */
export function Matchup({ players, meId, msLeft }: { players: PlayerView[]; meId: string; msLeft: number }) {
  const reduce = useReducedMotion();
  const secs = Math.max(0, Math.ceil(msLeft / 1000));
  return (
    <main className="mx-auto flex min-h-dvh max-w-6xl flex-col items-center justify-center gap-6 px-3 py-6 short:gap-3 sm:gap-10" aria-live="polite">
      <motion.h1 className="text-center font-display text-5xl uppercase sm:text-7xl short:text-4xl"
        initial={reduce ? false : { y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        Partida <span className="text-marker">encontrada!</span>
      </motion.h1>

      <ul className="flex flex-wrap items-center justify-center gap-2 sm:gap-5" aria-label="Jogadores da partida">
        {players.map((p, i) => (
          <Fragment key={p.id}>
            {i > 0 && (
              <motion.li aria-hidden className="vs-text select-none text-5xl sm:text-7xl short:text-4xl"
                initial={reduce ? false : { scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: -6 }}
                transition={{ type: 'spring', stiffness: 320, damping: 12, delay: 0.35 + i * 0.12 }}>
                X
              </motion.li>
            )}
            <motion.li
              className={`flex aspect-square w-28 flex-col items-center justify-center gap-2 border-[3px] border-ink p-2 sm:w-44 short:w-24 ${p.id === meId ? 'bg-[var(--sheet-me)] shadow-[5px_5px_0_var(--red)]' : 'bg-panel shadow-[5px_5px_0_rgb(var(--line-rgb))]'}`}
              initial={reduce ? false : { opacity: 0, x: i % 2 ? 80 : -80, scale: 0.7 }} animate={{ opacity: 1, x: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 220, damping: 16, delay: i * 0.12 }}>
              <Avatar name={p.nickname} size={56} muted={!p.connected} />
              <span className="w-full truncate text-center text-xs font-black sm:text-base" title={p.nickname}>@{p.nickname}</span>
              {p.id === meId && <span className="rounded-md bg-marker px-1.5 py-0.5 text-[10px] font-black uppercase text-black">você</span>}
            </motion.li>
          </Fragment>
        ))}
      </ul>

      <p className="text-center text-sm font-black uppercase tracking-[0.3em] text-ink/80" role="timer" aria-label={`Começa em ${secs}`}>
        Começa em <span className="text-2xl text-marker">{secs}</span>
      </p>
    </main>
  );
}
