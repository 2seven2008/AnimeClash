import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { DEFAULT_EFFECTS, EFFECT_LIMITS, EffectsConfig, RANKS, RARITIES, RankLetter, Rarity } from '@anime-rank/shared';
import { Model } from 'mongoose';
import { DEFAULT_RANK_THRESHOLDS, DEFAULT_RARITY_WEIGHTS, RankThreshold } from '../../domain/defaults';
import { assertValidWeights, RarityWeights } from '../../domain/draw/weighted-draw';
import { DomainError } from '../../domain/errors';
import { RoundTiming } from '../../domain/match/game-room';
import { assertValidThresholds } from '../../domain/scoring/scoring';
import { GameConfig, GameConfigDocument } from './game-config.schema';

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

/** Configuração editável em runtime (sem alterar código). Valida antes de persistir. */
@Injectable()
export class GameConfigService {
  constructor(@InjectModel(GameConfig.name) private readonly model: Model<GameConfigDocument>) {}

  async get(): Promise<EffectiveConfig> {
    const doc = await this.model.findOne({ key: 'default' }).lean();
    let effects = DEFAULT_EFFECTS;
    try { effects = validateEffects(DEFAULT_EFFECTS, (doc?.effects as Record<string, unknown> | undefined) ?? {}); } catch { /* valor salvo inválido: usa padrão */ }
    return {
      rarityWeights: { ...DEFAULT_RARITY_WEIGHTS, ...(doc?.rarityWeights as Partial<RarityWeights> | undefined) },
      rankThresholds: (doc?.rankThresholds as RankThreshold[] | undefined) ?? DEFAULT_RANK_THRESHOLDS,
      effects,
    };
  }

  async update(patch: ConfigPatch) {
    const current = await this.get();
    const next: EffectiveConfig = { ...current };

    if (patch.rarityWeights) {
      for (const k of Object.keys(patch.rarityWeights)) {
        if (!RARITIES.includes(k as Rarity)) throw new DomainError('INVALID_CONFIG', `Raridade desconhecida: ${k}`);
      }
      next.rarityWeights = { ...current.rarityWeights, ...patch.rarityWeights };
      assertValidWeights(next.rarityWeights);
    }
    if (patch.rankThresholds) {
      if (patch.rankThresholds.some((t) => !RANKS.includes(t.rank as RankLetter))) {
        throw new DomainError('INVALID_CONFIG', 'Rank desconhecido');
      }
      next.rankThresholds = patch.rankThresholds as RankThreshold[];
      assertValidThresholds(next.rankThresholds);
    }
    if (patch.effects) next.effects = validateEffects(current.effects, patch.effects as Record<string, unknown>);
    await this.model.updateOne({ key: 'default' }, { $set: next }, { upsert: true });
    return next;
  }
}
