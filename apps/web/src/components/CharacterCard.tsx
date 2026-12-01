'use client';
import { PlacedCharacter } from '@anime-rank/shared';
import { motion, useReducedMotion } from 'framer-motion';
import { useState } from 'react';
import { RARITY_LABEL } from '@/lib/labels';

/** Carta do personagem. Só exibe dados públicos (nunca atributos). */
export function CharacterCard({ c, reveal = false, small = false }: { c: PlacedCharacter; reveal?: boolean; small?: boolean }) {
  const reduce = useReducedMotion();
  const animate = reveal && !reduce;
  const strong = ['epico', 'lendario', 'mitico', 'secreto'].includes(c.rarity);
  // Imagem por cima da inicial: aparece suave quando carrega; se falhar (CDN fora, link quebrado) fica a inicial.
  const [img, setImg] = useState<'loading' | 'ok' | 'failed'>('loading');
  return (
    <motion.div
      className={`rarity-${c.rarity} ${small ? 'w-28' : 'w-36 sm:w-44 xl:w-60 short:w-28'} select-none`}
      initial={animate ? { rotateY: 100, scale: 0.8, opacity: 0 } : false}
      animate={{ rotateY: 0, scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 140, damping: 14 }}
      style={{ perspective: 900 }}
    >
      <div className="card-frame">
        <div className="card-face relative aspect-square">
          {img !== 'ok' && (
            <span aria-hidden className={`absolute inset-0 flex items-center justify-center font-logo ${small ? 'text-5xl' : 'text-7xl sm:text-9xl'}`}
              style={{ color: 'var(--rc)', opacity: 0.9, textShadow: '0 6px 30px rgba(0,0,0,.6)' }}>
              {c.name.slice(0, 1)}
            </span>
          )}
          {c.imageUrl && img !== 'failed' && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={c.imageUrl} alt={`Ilustração de ${c.name}`} referrerPolicy="no-referrer" onLoad={() => setImg('ok')} onError={() => setImg('failed')}
              className={`absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-500 ${img === 'ok' ? 'opacity-100' : 'opacity-0'}`} />
          )}
          <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/70 to-transparent px-2 pb-6 pt-2 text-center">
            <p className={`text-outline font-black leading-tight ${small ? 'text-[11px]' : 'text-sm sm:text-lg'}`}>{c.name}</p>
          </div>
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 pb-2 pt-8 text-center">
            <p className={`text-outline font-extrabold uppercase tracking-wide text-white/90 ${small ? 'text-[8px]' : 'text-[10px] sm:text-xs'}`}>{c.anime}</p>
            <p className={`text-outline font-black uppercase tracking-wider ${small ? 'text-[10px]' : 'text-xs sm:text-base'}`} style={{ color: 'var(--rc)' }}>{RARITY_LABEL[c.rarity]}</p>
          </div>
          {animate && strong && <span className="card-sheen" />}
        </div>
      </div>
    </motion.div>
  );
}

/** Verso da carta: personagem oculto ou aguardando. */
export function CardBack({ tilt = 0, label, small = false }: { tilt?: number; label?: string; small?: boolean }) {
  return (
    <div className={small ? 'w-28' : 'w-36 sm:w-44 xl:w-60 short:w-28'} style={{ transform: `rotate(${tilt}deg)` }}>
      <div className="card-frame">
        <div className="card-face flex aspect-square flex-col items-center justify-center gap-2" style={{ ['--rc' as string]: '#3a3a44' }}>
          <span className="font-black text-6xl text-marker sm:text-7xl">?</span>
          {label && <span className="px-2 text-center text-xs font-extrabold uppercase tracking-wide text-white/80 sm:text-sm">{label}</span>}
        </div>
      </div>
    </div>
  );
}
