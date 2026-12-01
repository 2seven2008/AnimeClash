'use client';
import { ATTRIBUTES, EffectsConfig, PlacedCharacter, Rarity, ShowcaseCharacter, effectOf } from '@anime-rank/shared';
import { motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { CardBack, CharacterCard } from '../CharacterCard';
import { BigCountdown, ContainerBurst, SlotReel } from '../Effects';
import { SlotSheet } from '../SlotSheet';

const EMPTY_BOARD = Object.fromEntries(ATTRIBUTES.map((a) => [a, null])) as Record<(typeof ATTRIBUTES)[number], PlacedCharacter | null>;

/**
 * Simula uma 1ª rodada com os efeitos do formulário (sem salvar e sem servidor):
 * contagem -> botões entram -> roleta -> container (se a raridade for alta o bastante).
 */
export function EffectsPreview({ fx, pool, rarity, runId }: { fx: EffectsConfig; pool: ShowcaseCharacter[]; rarity: Rarity; runId: number }) {
  const [t0] = useState(() => Date.now());
  const [now, setNow] = useState(t0);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 50); return () => clearInterval(id); }, []);

  const target: PlacedCharacter = useMemo(() => {
    const same = pool.filter((c) => c.rarity === rarity);
    return same[runId % Math.max(1, same.length)] ?? { name: 'Personagem de teste', anime: 'Pré-visualização', rarity, imageUrl: null };
  }, [pool, rarity, runId]);

  const countdownEnd = fx.countdownSeconds > 0 ? t0 + fx.countdownSeconds * 1000 : null;
  const rollStart = countdownEnd ?? t0;
  const rollEnd = rollStart + (fx.rouletteEnabled ? fx.rouletteMs : 0);
  const effect = effectOf(fx, target.rarity);
  const high = effect === 'container';
  const inCountdown = countdownEnd !== null && now < countdownEnd;
  const rolling = fx.rouletteEnabled && now >= rollStart && now < rollEnd;
  const burst = high && now >= rollEnd && now < rollEnd + fx.containerMs;

  let card: React.ReactNode;
  if (inCountdown) card = <CardBack label="?" />;
  else if (rolling) card = <SlotReel key="reel" items={fx.rouletteItems} durationMs={rollEnd - now} />;
  else {
    const c = <CharacterCard c={target} reveal />;
    card = effect !== 'none' ? <ContainerBurst c={target} active={burst} particles={fx.particles}>{c}</ContainerBurst> : c;
  }

  return (
    <div className="relative flex min-h-[26rem] flex-wrap items-center justify-center gap-8 overflow-hidden rounded-2xl border border-white/10 bg-black/40 p-6">
      {countdownEnd !== null && now < countdownEnd + 700 && <BigCountdown msLeft={countdownEnd - now} />}
      <div className="w-56">{!inCountdown && <SlotSheet label="Prévia dos atributos" side="left" intro={fx.buttonsIntro} board={EMPTY_BOARD} />}</div>
      <motion.div animate={burst && fx.screenShake && now < rollEnd + 600 ? { x: [0, -12, 11, -9, 7, -4, 2, 0] } : { x: 0 }} transition={{ duration: 0.5 }}>{card}</motion.div>
    </div>
  );
}
