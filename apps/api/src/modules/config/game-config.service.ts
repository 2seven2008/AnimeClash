import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { applyConfigPatch, ConfigPatch, EffectiveConfig, resolveConfig, StoredConfig } from '../../domain/config';
import { GameConfig, GameConfigDocument } from './game-config.schema';

// Regras puras vivem no domínio (compartilhadas com o Worker); reexportadas para quem já importava daqui.
export { timingFrom, validateEffects } from '../../domain/config';
export type { ConfigPatch, EffectiveConfig } from '../../domain/config';

/** Configuração editável em runtime (sem alterar código). Valida antes de persistir. */
@Injectable()
export class GameConfigService {
  constructor(@InjectModel(GameConfig.name) private readonly model: Model<GameConfigDocument>) {}

  async get(): Promise<EffectiveConfig> {
    return resolveConfig((await this.model.findOne({ key: 'default' }).lean()) as StoredConfig | null);
  }

  async update(patch: ConfigPatch) {
    const next = applyConfigPatch(await this.get(), patch);
    await this.model.updateOne({ key: 'default' }, { $set: next }, { upsert: true });
    return next;
  }
}
