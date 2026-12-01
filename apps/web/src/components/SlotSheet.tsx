'use client';
import { ATTRIBUTES, Attribute, PlacedCharacter } from '@anime-rank/shared';
import { motion, useReducedMotion } from 'framer-motion';
import { ATTR_COLOR, ATTR_HINT, ATTR_LABEL, RARITY_LABEL } from '@/lib/labels';

interface Props {
  board: Record<Attribute, PlacedCharacter | null>;
  /** 'left' = caixa à esquerda do nome (seu lado); 'right' = espelhado (adversário). */
  side: 'left' | 'right';
  selected?: Attribute | null;
  canChoose?: boolean;
  onSelect?: (a: Attribute) => void;
  label: string;
  /** Anima a entrada das caixas (deslizam do lado de fora, uma de cada vez). */
  intro?: boolean;
}

/**
 * Coluna de cinco atributos. Livre = caixa "?"; ocupado = caixa na cor da raridade com o personagem abaixo do nome.
 * Só a coluna do próprio jogador é clicável.
 */
export function SlotSheet({ board, side, selected = null, canChoose = false, onSelect, label, intro = false }: Props) {
  const mirror = side === 'right';
  const reduce = useReducedMotion();
  const animateIn = intro && !reduce;
  return (
    <ul className="flex flex-col gap-3 sm:gap-4 short:gap-1.5" aria-label={label}>
      {ATTRIBUTES.map((a, i) => {
        const placed = board[a];
        const isSel = selected === a;
        const clickable = !!onSelect && canChoose && !placed;
        const box = (
          <span
            aria-hidden
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-2xl font-black transition sm:h-12 sm:w-12 xl:h-14 xl:w-14 xl:text-3xl short:h-9 short:w-9 short:text-lg ${
              placed ? `rarity-${placed.rarity} text-white` : isSel ? 'bg-marker text-table shadow-[0_0_22px_rgb(var(--accent-rgb)/.6)]' : 'bg-slot text-table'
            } ${clickable && !isSel ? 'group-hover:bg-white group-hover:shadow-[0_0_18px_rgba(255,255,255,.35)]' : ''}`}
            style={placed ? { background: 'var(--rc)' } : undefined}
          >
            {placed ? placed.name.slice(0, 1) : isSel ? '✓' : '?'}
          </span>
        );
        const text = (
          <span className={`min-w-0 ${mirror ? 'text-right' : 'text-left'}`}>
            <span className="text-outline block truncate text-sm font-black uppercase leading-none tracking-wide sm:text-xl xl:text-3xl short:text-sm" style={{ color: ATTR_COLOR[a] }}>{ATTR_LABEL[a]}</span>
            {placed ? (
              <span className={`rarity-${placed.rarity} mt-1 block truncate text-[11px] font-bold sm:text-xs`}>
                <span style={{ color: 'var(--rc)' }} aria-label={RARITY_LABEL[placed.rarity]}>●</span> {placed.name}
              </span>
            ) : (
              <span className="mt-1 hidden truncate text-[11px] font-semibold text-ink/55 xl:block">{clickable ? ATTR_HINT[a] : ' '}</span>
            )}
          </span>
        );
        return (
          <motion.li
            key={a}
            initial={animateIn ? { opacity: 0, x: mirror ? 80 : -80, scale: 0.6 } : false}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 380, damping: 20, delay: animateIn ? 0.12 + i * 0.09 : 0 }}
          >
            <button
              type="button"
              disabled={!clickable}
              aria-pressed={onSelect ? isSel : undefined}
              aria-label={`${ATTR_LABEL[a]}${placed ? `: ${placed.name}` : ': livre'}`}
              onClick={() => onSelect?.(a)}
              className={`group flex w-full items-center gap-3 ${mirror ? 'flex-row-reverse' : ''} disabled:cursor-default ${clickable ? 'cursor-pointer' : ''}`}
            >
              {box}{text}
            </button>
          </motion.li>
        );
      })}
    </ul>
  );
}
