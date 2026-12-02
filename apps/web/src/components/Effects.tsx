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
// Roleta em estilo mangá: quadros de "?" passando com linhas de velocidade e a onomatopeia
// "GIRA GIRA!!". Não mostra nem carrega nenhum personagem (nem imagem) durante o giro; o sorteado
// só aparece quando a roleta para. O personagem já foi sorteado pelo servidor antes da animação.
// ---------------------------------------------------------------------------------------------
function ReelPanel({ i }: { i: number }) {
  return <div className={`mg-reel-panel ${i % 2 ? 'mg-reel-panel-alt' : ''}`}><span className="font-manga">?</span></div>;
}

export function SlotReel({ items, durationMs }: { items: number; durationMs: number }) {
  const reduce = useReducedMotion();
  const [dur] = useState(durationMs); // fixa no 1º render: re-renders não reiniciam a roleta
  const n = items + 1;
  return (
    <div className={`${CARD_W} relative select-none`} aria-label="Sorteando personagem…" role="img">
      <div className="card-frame">
        <div className="relative aspect-square overflow-hidden bg-[#111]">
          {reduce || dur < 250 ? <ReelPanel i={0} /> : (
            <motion.div
              className="absolute inset-x-0 top-0 flex flex-col"
              style={{ height: `${n * 100}%` }}
              initial={{ y: '0%' }}
              animate={{ y: `${(-(n - 1) / n) * 100}%` }}
              transition={{ duration: dur / 1000, ease: [0.12, 0.75, 0.2, 1] }}
            >
              {Array.from({ length: n }, (_, i) => <div key={i} style={{ height: `${100 / n}%` }}><ReelPanel i={i} /></div>)}
            </motion.div>
          )}
          {!reduce && <div aria-hidden className="mg-reel-lines" />}
        </div>
      </div>
      <motion.span aria-hidden className="mg-reel-fx font-manga"
        animate={reduce ? undefined : { rotate: [-8, 6, -8], scale: [1, 1.12, 1] }} transition={{ duration: 0.35, repeat: Infinity }}>
        GIRA GIRA!!
      </motion.span>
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
