'use client';
import { PlacedCharacter } from '@anime-rank/shared';
import { motion, useReducedMotion } from 'framer-motion';
import { RARITY_LABEL } from '@/lib/labels';

/** Carta do personagem. Só exibe dados públicos (nunca atributos). */
export function CharacterCard({ c, reveal = false, small = false }: { c: PlacedCharacter; reveal?: boolean; small?: boolean }) {
  const reduce = useReducedMotion();
  const animate = reveal && !reduce;
  const strong = ['epico', 'lendario', 'mitico', 'secreto'].includes(c.rarity);
  return (
    <motion.div
      className={`rarity-${c.rarity} ${small ? 'w-36' : 'w-64 sm:w-72'} select-none`}
      initial={animate ? { rotateY: 100, scale: 0.8, opacity: 0 } : false}
      animate={{ rotateY: 0, scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 140, damping: 14 }}
      style={{ perspective: 900 }}
    >
      <div className="card-frame">
        <div className={`card-face ${small ? 'aspect-[3/4]' : 'aspect-[3/4]'} flex flex-col`}>
          <div className={`flex items-center justify-between ${small ? 'px-2 pt-2' : 'px-4 pt-3'}`}>
            <span className={`rounded-full border-2 border-white/80 font-bold ${small ? 'px-2 text-[10px]' : 'px-3 py-0.5 text-sm'}`} style={{ background: 'var(--rc)', color: c.rarity === 'secreto' ? '#1B1747' : '#fff' }}>
              {RARITY_LABEL[c.rarity]}
            </span>
          </div>
          <div className="relative flex flex-1 items-center justify-center overflow-hidden">
            {c.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={c.imageUrl} alt={`Ilustração de ${c.name}`} className="h-full w-full object-cover" loading="lazy" />
            ) : (
              <span aria-hidden className={`font-display ${small ? 'text-6xl' : 'text-9xl'}`} style={{ color: 'var(--rc)', textShadow: '4px 4px 0 rgba(255,255,255,.12)' }}>
                {c.name.slice(0, 1)}
              </span>
            )}
          </div>
          <div className={`border-t-[3px] border-white/80 bg-ink/90 ${small ? 'p-2' : 'p-4'}`}>
            <p className={`font-display leading-tight ${small ? 'text-xs' : 'text-xl'}`}>{c.name}</p>
            <p className={`text-white/75 ${small ? 'text-[10px]' : 'text-sm'}`}>{c.anime}</p>
          </div>
          {animate && strong && <span className="card-sheen" />}
        </div>
      </div>
    </motion.div>
  );
}

/** Verso da carta: mostra que há um personagem oculto (atributos sempre secretos). */
export function CardBack({ tilt = 0 }: { tilt?: number }) {
  return (
    <div className="w-40 sm:w-52" style={{ transform: `rotate(${tilt}deg)` }}>
      <div className="rounded-[22px] border-[3px] border-ink bg-ink p-1.5 shadow-panel">
        <div className="card-face flex aspect-[3/4] flex-col items-center justify-center gap-3">
          <span className="font-display text-6xl text-marker">?</span>
          <div className="flex flex-col gap-1.5">{[0, 1, 2, 3, 4].map((i) => <span key={i} className="h-2 w-20 rounded-full bg-white/25" />)}</div>
        </div>
      </div>
    </div>
  );
}
