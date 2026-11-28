import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { RANKS, RARITIES, RankLetter, Rarity } from '@anime-rank/shared';
import { Model } from 'mongoose';
import { DEFAULT_RANK_THRESHOLDS, DEFAULT_RARITY_WEIGHTS, RankThreshold } from '../../domain/defaults';
import { assertValidWeights, RarityWeights } from '../../domain/draw/weighted-draw';
import { DomainError } from '../../domain/errors';
import { assertValidThresholds } from '../../domain/scoring/scoring';
import { GameConfig, GameConfigDocument } from './game-config.schema';

export interface EffectiveConfig {
  rarityWeights: RarityWeights;
  rankThresholds: RankThreshold[];
}

/** Configuração editável em runtime (sem alterar código). Valida antes de persistir. */
@Injectable()
export class GameConfigService {
  constructor(@InjectModel(GameConfig.name) private readonly model: Model<GameConfigDocument>) {}

  async get(): Promise<EffectiveConfig> {
    const doc = await this.model.findOne({ key: 'default' }).lean();
    return {
      rarityWeights: { ...DEFAULT_RARITY_WEIGHTS, ...(doc?.rarityWeights as Partial<RarityWeights> | undefined) },
      rankThresholds: (doc?.rankThresholds as RankThreshold[] | undefined) ?? DEFAULT_RANK_THRESHOLDS,
    };
  }

  async update(patch: { rarityWeights?: Partial<RarityWeights>; rankThresholds?: { rank: string; min: number }[] }) {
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
    await this.model.updateOne({ key: 'default' }, { $set: next }, { upsert: true });
    return next;
  }
}
