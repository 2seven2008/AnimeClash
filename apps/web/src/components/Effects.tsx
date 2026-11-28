'use client';
import { PlacedCharacter, RARITIES, Rarity, ShowcaseCharacter } from '@anime-rank/shared';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { RARITY_LABEL } from '@/lib/labels';
import { CharacterCard } from './CharacterCard';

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
      <p className="text-outline absolute bottom-[18%] text-sm font-black uppercase tracking-[0.3em] text-ink/80 sm:text-base">Prepare-se</p>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Roleta caça-níquel: uma "bobina" vertical de cartas que desacelera e para no personagem sorteado.
// Puramente visual: o personagem já foi sorteado pelo servidor antes da animação começar.
// ---------------------------------------------------------------------------------------------
function pickDecoys(pool: ShowcaseCharacter[], target: PlacedCharacter, n: number, seed: string): PlacedCharacter[] {
  const others = pool.filter((c) => c.name !== target.name);
  const fallback: PlacedCharacter[] = RARITIES.map((r) => ({ name: '???', anime: '', rarity: r, imageUrl: null }));
  const src = others.length ? others : fallback;
  // pseudo-aleatório estável por rodada (não muda a cada re-render)
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const out: PlacedCharacter[] = [];
  for (let i = 0; i < n; i++) { h = Math.imul(h ^ (h >>> 15), 2246822507) ^ i; out.push(src[Math.abs(h) % src.length]); }
  // Os últimos antes do alvo tendem a ser raros: dá a sensação de "quase!".
  const rare = src.filter((c) => RARITIES.indexOf(c.rarity) >= 3);
  if (rare.length && n > 3) { out[n - 1] = rare[Math.abs(h) % rare.length]; out[n - 3] = rare[Math.abs(h >> 3) % rare.length]; }
  return out;
}

function ReelFace({ c }: { c: PlacedCharacter }) {
  return (
    <div className={`rarity-${c.rarity} card-face relative aspect-square w-full shrink-0`}>
      {c.imageUrl
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={c.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
        : <span aria-hidden className="absolute inset-0 flex items-center justify-center font-logo text-7xl sm:text-8xl" style={{ color: 'var(--rc)' }}>{c.name.slice(0, 1)}</span>}
      <p className="text-outline absolute inset-x-0 top-2 truncate px-2 text-center text-sm font-black sm:text-base">{c.name}</p>
      <p className="text-outline absolute inset-x-0 bottom-2 text-center text-xs font-black uppercase" style={{ color: 'var(--rc)' }}>{RARITY_LABEL[c.rarity]}</p>
    </div>
  );
}

export function SlotReel({ target, pool, items, durationMs, seed }: { target: PlacedCharacter; pool: ShowcaseCharacter[]; items: number; durationMs: number; seed: string }) {
  const reduce = useReducedMotion();
  // Fixa a duração no primeiro render (re-renders não reiniciam a roleta).
  const [dur] = useState(durationMs);
  // Fixa também os figurantes: se a vitrine carregar no meio, a bobina não troca.
  const [strip] = useState(() => [...pickDecoys(pool, target, items, seed), target]);
  const n = strip.length;
  if (reduce || dur < 250) return <CharacterCard c={target} />;
  durationMs = dur;
  return (
    <div className={`${CARD_W} select-none`} aria-label="Sorteando personagem…" role="img">
      <div className="card-frame relative">
        <div className="relative aspect-square overflow-hidden rounded-lg">
          <motion.div
            className="absolute inset-x-0 top-0 flex flex-col"
            style={{ height: `${n * 100}%` }}
            initial={{ y: '0%', filter: 'blur(0px)' }}
            animate={{ y: `${(-(n - 1) / n) * 100}%`, filter: ['blur(0px)', 'blur(3px)', 'blur(3px)', 'blur(0px)'] }}
            transition={{ y: { duration: durationMs / 1000, ease: [0.12, 0.75, 0.2, 1] }, filter: { duration: durationMs / 1000, times: [0, 0.1, 0.7, 1] } }}
          >
            {strip.map((c, i) => <div key={i} className="h-full" style={{ height: `${100 / n}%` }}><ReelFace c={c} /></div>)}
          </motion.div>
          {/* vidro da máquina: sombra em cima e embaixo + linha central */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/70 via-transparent to-black/70" />
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-marker/70 shadow-[0_0_12px_#ffd60a]" />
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
export const isHigh = (r: Rarity, min: Rarity) => RARITIES.indexOf(r) >= RARITIES.indexOf(min);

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
