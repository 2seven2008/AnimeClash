'use client';
import { RankLetter } from '@anime-rank/shared';
import { motion, useReducedMotion } from 'framer-motion';

const FILL: Record<RankLetter, string> = {
  E: '#8B93A7', D: '#2FB574', C: '#2F80ED', B: '#9B51E0', A: '#F2A33A', S: '#E5384F', SS: 'conic-gradient(#ff6ec7,#ffe66d,#5cf2c4,#6ec6ff,#b18cff,#ff6ec7)',
};

/** Carimbo do rank: entra "batendo" na tela. Escala e rotação, sem piscar. */
export function RankStamp({ rank, delay = 0, size = 'md' }: { rank: RankLetter; delay?: number; size?: 'md' | 'lg' }) {
  const reduce = useReducedMotion();
  const dim = size === 'lg' ? 'h-24 min-w-24 text-6xl' : 'h-14 min-w-14 text-3xl';
  return (
    <motion.span
      role="img" aria-label={`Rank ${rank}`}
      className={`inline-flex ${dim} items-center justify-center rounded-xl border-[4px] border-ink px-3 font-display text-white shadow-panel`}
      style={{ background: FILL[rank], textShadow: rank === 'SS' ? '2px 2px 0 #1B1747' : '2px 2px 0 rgba(27,23,71,.5)' }}
      initial={reduce ? false : { scale: 3, rotate: -22, opacity: 0 }}
      animate={{ scale: 1, rotate: -6, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 380, damping: 16, delay }}
    >
      {rank}
    </motion.span>
  );
}
