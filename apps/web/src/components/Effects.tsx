'use client';
import { PlacedCharacter } from '@anime-rank/shared';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { RARITY_LABEL } from '@/lib/labels';

const CARD_W = 'w-36 sm:w-44 xl:w-60 short:w-28';

// ---------------------------------------------------------------------------------------------
// Contagem regressiva grande no centro da tela (5, 4, 3, 2, 1, VALENDO!)
// ---------------------------------------------------------------------------------------------
export function BigCountdown({ msLeft }: { msLeft: number }) {
  const reduce = useReducedMotion();
  const n = Math.ceil(msLeft / 1000);
  const label = n > 0 ? String(n) : 'VALENDO!';
  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-[2px]" role="timer" aria-live="assertive" aria-label={n > 0 ? `Começa em ${n}` : 'Valendo'}>
      <AnimatePresence mode="popLayout">
        <motion.span
          key={label}
          className={`vs-text select-none ${n > 0 ? 'text-[10rem] sm:text-[14rem]' : 'text-6xl sm:text-8xl'}`}
          initial={reduce ? false : { scale: 2.4, opacity: 0, rotate: -8 }}
          animate={{ scale: 1, opacity: 1, rotate: -4 }}
          exit={reduce ? undefined : { scale: 0.4, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 18 }}
        >
          {label}
        </motion.span>
      </AnimatePresence>
      <p className="text-outline absolute bottom-[18%] text-sm font-black uppercase tracking-[0.3em] text-white sm:text-base">Prepare-se</p>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Roleta: bobina vertical só com "???" e um quadrado "?" girando no centro. Não mostra nem carrega
// nenhum personagem (nem imagem) durante o giro; o sorteado só aparece quando a roleta para.
// O personagem já foi sorteado pelo servidor antes da animação começar.
// ---------------------------------------------------------------------------------------------
function HiddenFace() {
  return (
    <div className="card-face relative flex aspect-square w-full shrink-0 items-center justify-center" style={{ ['--rc' as string]: '#3a3a44' }}>
      <span className="text-outline text-4xl font-black tracking-widest text-white/70 sm:text-5xl">???</span>
    </div>
  );
}

export function SlotReel({ items, durationMs }: { items: number; durationMs: number }) {
  const reduce = useReducedMotion();
  const [dur] = useState(durationMs); // fixa no 1º render: re-renders não reiniciam a roleta
  const n = items + 1;
  return (
    <div className={`${CARD_W} select-none`} aria-label="Sorteando personagem…" role="img">
      <div className="card-frame relative">
        <div className="relative aspect-square overflow-hidden rounded-lg">
          {reduce || dur < 250 ? <HiddenFace /> : (
            <motion.div
              className="absolute inset-x-0 top-0 flex flex-col"
              style={{ height: `${n * 100}%` }}
              initial={{ y: '0%', filter: 'blur(0px)' }}
              animate={{ y: `${(-(n - 1) / n) * 100}%`, filter: ['blur(0px)', 'blur(3px)', 'blur(3px)', 'blur(0px)'] }}
              transition={{ y: { duration: dur / 1000, ease: [0.12, 0.75, 0.2, 1] }, filter: { duration: dur / 1000, times: [0, 0.1, 0.7, 1] } }}
            >
              {Array.from({ length: n }, (_, i) => <div key={i} style={{ height: `${100 / n}%` }}><HiddenFace /></div>)}
            </motion.div>
          )}
          {/* vidro da máquina: sombra em cima e embaixo + linha central */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/70 via-transparent to-black/70" />
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-marker/70 shadow-[0_0_12px_var(--accent)]" />
          {/* quadrado "?" girando no centro durante todo o giro */}
          <motion.span aria-hidden
            className="absolute left-1/2 top-1/2 -ml-8 -mt-8 flex h-16 w-16 items-center justify-center rounded-xl border-2 border-marker bg-black/85 text-4xl font-black text-marker shadow-[0_0_24px_rgb(var(--accent-rgb)/.5)] sm:-ml-10 sm:-mt-10 sm:h-20 sm:w-20 sm:text-5xl"
            animate={reduce ? undefined : { rotate: 360 }} transition={{ duration: 1.1, repeat: Infinity, ease: 'linear' }}>
            ?
          </motion.span>
        </div>
        <span aria-hidden className="absolute -left-3 top-1/2 -translate-y-1/2 text-2xl text-marker drop-shadow">▶</span>
        <span aria-hidden className="absolute -right-3 top-1/2 -translate-y-1/2 text-2xl text-marker drop-shadow">◀</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Efeito "container": raios de luz girando, clarão, partículas e faixa com a raridade.
// ---------------------------------------------------------------------------------------------

export function ContainerBurst({ c, active, particles, children }: { c: PlacedCharacter; active: boolean; particles: boolean; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const dots = useMemo(() => Array.from({ length: 18 }, (_, i) => ({ a: (i / 18) * Math.PI * 2, d: 90 + (i % 4) * 30, s: 4 + (i % 3) * 3 })), []);
  return (
    <div className={`rarity-${c.rarity} relative`}>
      {/* raios de luz atrás da carta (ficam sutis depois do efeito para marcar a raridade alta) */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 -z-10 aspect-square w-[190%] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ background: 'repeating-conic-gradient(from 0deg, color-mix(in srgb, var(--rc) 70%, transparent) 0deg 8deg, transparent 8deg 24deg)', maskImage: 'radial-gradient(circle, black 20%, transparent 68%)', WebkitMaskImage: 'radial-gradient(circle, black 20%, transparent 68%)' }}
        initial={reduce ? false : { opacity: 0, scale: 0.3 }}
        animate={{ opacity: active ? 1 : 0.35, scale: 1, rotate: reduce ? 0 : 360 }}
        transition={{ opacity: { duration: 0.4 }, scale: { duration: 0.5 }, rotate: { duration: 14, repeat: Infinity, ease: 'linear' } }}
      />
      <motion.div animate={active && !reduce ? { scale: [0.85, 1.12, 1] } : { scale: 1 }} transition={{ duration: 0.7, times: [0, 0.45, 1] }}>
        {children}
      </motion.div>
      <AnimatePresence>
        {active && (
          <>
            <motion.div key="flash" aria-hidden className="pointer-events-none absolute inset-0 rounded-2xl" style={{ background: 'radial-gradient(circle, white 0%, var(--rc) 40%, transparent 70%)' }}
              initial={{ opacity: 0.95, scale: 0.6 }} animate={{ opacity: 0, scale: 2.2 }} exit={{ opacity: 0 }} transition={{ duration: 0.8 }} />
            {particles && !reduce && dots.map((p, i) => (
              <motion.span key={`p${i}`} aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 rounded-full"
                style={{ width: p.s, height: p.s, background: i % 3 ? 'var(--rc)' : '#fff', boxShadow: '0 0 8px var(--rc)' }}
                initial={{ x: 0, y: 0, opacity: 1 }} animate={{ x: Math.cos(p.a) * p.d * 1.6, y: Math.sin(p.a) * p.d * 1.6, opacity: 0 }}
                transition={{ duration: 1.1 + (i % 4) * 0.15, ease: 'easeOut' }} />
            ))}
            <motion.p key="banner" className="text-outline pointer-events-none absolute inset-x-[-30%] -bottom-9 text-center text-xl font-black italic uppercase tracking-wider sm:text-3xl"
              style={{ color: 'var(--rc)' }} initial={{ y: 20, opacity: 0, scale: 0.6 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 14, delay: 0.15 }}>
              {RARITY_LABEL[c.rarity]}!
            </motion.p>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
