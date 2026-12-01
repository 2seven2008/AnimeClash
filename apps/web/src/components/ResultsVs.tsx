'use client';
import { ATTRIBUTES, ResultPlayerView } from '@anime-rank/shared';
import { motion, useReducedMotion } from 'framer-motion';
import { ATTR_COLOR, ATTR_LABEL, RARITY_LABEL } from '@/lib/labels';
import { Avatar } from './Avatar';
import { CountUp } from './CountUp';
import { RankStamp } from './RankStamp';

/** Coluna de atributos revelados: a caixa "?" vira o número; amarelo = categoria vencida. */
function RevealColumn({ p, side, step }: { p: ResultPlayerView; side: 'left' | 'right'; step: number }) {
  const mirror = side === 'right';
  return (
    <ul className="flex flex-col gap-3 sm:gap-4 short:gap-1.5" aria-label={`Atributos de ${p.nickname}`}>
      {ATTRIBUTES.map((a, i) => {
        const cell = p.slots[a];
        const shown = i < step;
        const won = shown && p.categoriesWon.includes(a);
        return (
          <li key={a} className={`flex items-center gap-3 ${mirror ? 'flex-row-reverse' : ''}`}>
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-xl font-black tabular-nums transition-colors duration-300 sm:h-12 sm:w-12 xl:h-14 xl:w-14 xl:text-2xl short:h-9 short:w-9 short:text-base ${
                won ? 'bg-marker text-table shadow-[0_0_22px_rgb(var(--accent-rgb)/.55)]' : shown ? 'bg-white/10 text-ink ring-1 ring-white/25' : 'bg-slot text-table'
              }`}
              aria-label={shown ? `${cell.value}${won ? ', venceu' : ''}` : 'Oculto'}
            >
              {shown ? <CountUp to={cell.value} /> : '?'}
            </span>
            <span className={`min-w-0 ${mirror ? 'text-right' : 'text-left'}`}>
              <span className="text-outline block truncate text-sm font-black uppercase leading-none tracking-wide sm:text-xl xl:text-3xl short:text-sm" style={{ color: ATTR_COLOR[a] }}>{ATTR_LABEL[a]}</span>
              <span className={`rarity-${cell.character.rarity} mt-1 block truncate text-[11px] font-bold sm:text-xs`}>
                <span style={{ color: 'var(--rc)' }} aria-label={RARITY_LABEL[cell.character.rarity]}>●</span> {cell.character.name}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Score({ p, me, winner, show }: { p: ResultPlayerView; me: boolean; winner: boolean; show: boolean }) {
  return (
    <div className={`flex w-36 flex-col items-center gap-2 rounded-2xl border bg-black/70 p-3 sm:w-44 xl:w-56 short:w-28 short:gap-1 short:p-2 ${winner && show ? 'border-marker shadow-[0_0_30px_rgb(var(--accent-rgb)/.35)]' : 'border-white/10'}`}>
      <span className="flex w-full min-w-0 items-center justify-center gap-1.5">
        <Avatar name={p.nickname} size={22} />
        <span className="truncate text-xs font-extrabold sm:text-sm" title={p.nickname}>@{p.nickname}</span>
      </span>
      {me && <span className="rounded-md bg-marker px-1.5 py-0.5 text-[10px] font-black uppercase text-table">você</span>}
      <span className="text-[10px] font-bold uppercase tracking-widest text-ink/60">Média</span>
      <span className="text-3xl font-black tabular-nums sm:text-4xl xl:text-5xl">{show ? <CountUp to={p.average} decimals={2} ms={900} /> : '—'}</span>
      <span className="h-14">{show && <RankStamp rank={p.rank} delay={0.5} />}</span>
      <span className="text-[11px] font-semibold text-ink/65">{show ? `${p.categoriesWon.length} ${p.categoriesWon.length === 1 ? 'categoria vencida' : 'categorias vencidas'}` : ' '}</span>
    </div>
  );
}

/** Resultado em arena (2 jogadores): mesmo layout da partida, com os valores revelados linha a linha. */
export function ResultsVs({ players, meId, winnerIds, step }: { players: ResultPlayerView[]; meId: string; winnerIds: string[]; step: number }) {
  const reduce = useReducedMotion();
  // Você sempre à esquerda, como na partida.
  const [left, right] = players[0].playerId === meId ? players : [players[1], players[0]];
  const show = step > ATTRIBUTES.length - 1;
  return (
    <section aria-label="Comparação dos jogadores" className="grid w-full grid-cols-2 items-center gap-x-3 gap-y-6 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-x-6 short:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] short:gap-x-3 short:gap-y-0">
      <div className="order-2 min-w-0 lg:order-1 short:order-1"><RevealColumn p={left} side="left" step={step} /></div>
      <div className="order-1 col-span-2 flex items-center justify-center gap-2 sm:gap-4 lg:order-2 lg:col-span-1 short:order-2 short:col-span-1">
        <Score p={left} me={left.playerId === meId} winner={winnerIds.includes(left.playerId)} show={show} />
        <motion.span aria-hidden className="vs-text select-none text-5xl sm:text-7xl xl:text-8xl short:text-4xl"
          initial={reduce ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, rotate: -6, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}>
          VS
        </motion.span>
        <Score p={right} me={right.playerId === meId} winner={winnerIds.includes(right.playerId)} show={show} />
      </div>
      <div className="order-3 min-w-0"><RevealColumn p={right} side="right" step={step} /></div>
    </section>
  );
}
