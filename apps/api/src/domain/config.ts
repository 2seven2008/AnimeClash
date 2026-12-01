import { DEFAULT_EFFECTS, EFFECT_LIMITS, EffectsConfig, RANKS, RARITIES, RankLetter, Rarity } from '@anime-rank/shared';
import { DEFAULT_RANK_THRESHOLDS, DEFAULT_RARITY_WEIGHTS, RankThreshold } from './defaults';
import { assertValidWeights, RarityWeights } from './draw/weighted-draw';
import { DomainError } from './errors';
import { RoundTiming } from './match/game-room';
import { assertValidThresholds } from './scoring/scoring';

/** Configuração do jogo editável pelo admin. Regras puras: quem persiste é o NestJS (Mongo) ou o Worker (D1). */
export interface EffectiveConfig {
  rarityWeights: RarityWeights;
  rankThresholds: RankThreshold[];
  effects: EffectsConfig;
}

export interface ConfigPatch {
  rarityWeights?: Partial<RarityWeights>;
  rankThresholds?: { rank: string; min: number }[];
  effects?: Partial<EffectsConfig>;
}

export interface StoredConfig { rarityWeights?: unknown; rankThresholds?: unknown; effects?: unknown }

const BOOL_KEYS = ['buttonsIntro', 'rouletteEnabled', 'containerEnabled', 'screenShake', 'particles'] as const;

/** Valida e normaliza efeitos. Campos desconhecidos são rejeitados. */
export function validateEffects(base: EffectsConfig, patch: Record<string, unknown>): EffectsConfig {
  const next: EffectsConfig = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (k in EFFECT_LIMITS) {
      const [min, max] = EFFECT_LIMITS[k as keyof typeof EFFECT_LIMITS];
      if (!Number.isInteger(v) || (v as number) < min || (v as number) > max) throw new DomainError('INVALID_CONFIG', `${k} deve ser inteiro entre ${min} e ${max}`);
      (next as unknown as Record<string, unknown>)[k] = v;
    } else if ((BOOL_KEYS as readonly string[]).includes(k)) {
      if (typeof v !== 'boolean') throw new DomainError('INVALID_CONFIG', `${k} deve ser verdadeiro/falso`);
      (next as unknown as Record<string, unknown>)[k] = v;
    } else if (k === 'containerMinRarity') {
      if (!RARITIES.includes(v as Rarity)) throw new DomainError('INVALID_CONFIG', 'Raridade desconhecida');
      next.containerMinRarity = v as Rarity;
    } else {
      throw new DomainError('INVALID_CONFIG', `Efeito desconhecido: ${k}`);
    }
  }
  return next;
}

/** Converte efeitos em tempos que o servidor impõe a cada rodada. */
export function timingFrom(e: EffectsConfig): RoundTiming {
  const min = RARITIES.indexOf(e.containerMinRarity);
  return {
    introMs: e.countdownSeconds * 1000,
    rollMs: e.rouletteEnabled ? e.rouletteMs : 0,
    highlightMs: e.containerEnabled ? e.containerMs : 0,
    highlightRarities: e.containerEnabled ? RARITIES.filter((_, i) => i >= min) : [],
  };
}

/** Configuração efetiva a partir do que está salvo (ou nada salvo). Valor salvo inválido cai no padrão. */
export function resolveConfig(stored: StoredConfig | null | undefined): EffectiveConfig {
  let effects = DEFAULT_EFFECTS;
  try { effects = validateEffects(DEFAULT_EFFECTS, (stored?.effects as Record<string, unknown> | undefined) ?? {}); } catch { /* usa padrão */ }
  return {
    rarityWeights: { ...DEFAULT_RARITY_WEIGHTS, ...(stored?.rarityWeights as Partial<RarityWeights> | undefined) },
    rankThresholds: (stored?.rankThresholds as RankThreshold[] | undefined) ?? DEFAULT_RANK_THRESHOLDS,
    effects,
  };
}

/** Aplica uma alteração do admin, validando tudo. Lança DomainError('INVALID_CONFIG'). */
export function applyConfigPatch(current: EffectiveConfig, patch: ConfigPatch): EffectiveConfig {
  const next: EffectiveConfig = { ...current };
  if (patch.rarityWeights) {
    for (const k of Object.keys(patch.rarityWeights)) {
      if (!RARITIES.includes(k as Rarity)) throw new DomainError('INVALID_CONFIG', `Raridade desconhecida: ${k}`);
    }
    next.rarityWeights = { ...current.rarityWeights, ...patch.rarityWeights };
    assertValidWeights(next.rarityWeights);
  }
  if (patch.rankThresholds) {
    if (patch.rankThresholds.some((t) => !RANKS.includes(t.rank as RankLetter))) throw new DomainError('INVALID_CONFIG', 'Rank desconhecido');
    next.rankThresholds = patch.rankThresholds as RankThreshold[];
    assertValidThresholds(next.rankThresholds);
  }
  if (patch.effects) next.effects = validateEffects(current.effects, patch.effects as Record<string, unknown>);
  return next;
}
