import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { AttributeValues, Rarity } from '@anime-rank/shared';
import { isValidObjectId, Model } from 'mongoose';
import { PoolEntry } from '../../domain/draw/weighted-draw';
import { CreateCharacterDto, UpdateCharacterDto } from './characters.dto';
import { Character, CharacterDocument, CharacterStatus } from './character.schema';

@Injectable()
export class CharactersService {
  constructor(@InjectModel(Character.name) private readonly model: Model<CharacterDocument>) {}

  // ---- Admin (retorna atributos: uso restrito a controllers com RolesGuard('admin')) ----
  create(dto: CreateCharacterDto) {
    return this.model.create({ ...dto, status: 'draft', version: 1 });
  }

  list(status?: CharacterStatus) {
    return this.model.find(status ? { status } : {}).select('+attributes').sort({ anime: 1, name: 1 }).lean();
  }

  async get(id: string) {
    const doc = isValidObjectId(id) ? await this.model.findById(id).select('+attributes').lean() : null;
    if (!doc) throw new NotFoundException({ error: 'CHARACTER_NOT_FOUND' });
    return doc;
  }

  async update(id: string, dto: UpdateCharacterDto) {
    const current = await this.get(id);
    const attrsChanged =
      !!dto.attributes && JSON.stringify(sortedAttrs(dto.attributes)) !== JSON.stringify(sortedAttrs(current.attributes));
    const updated = await this.model
      .findByIdAndUpdate(
        id,
        { $set: { ...dto, ...(attrsChanged ? { status: 'review' } : {}) }, ...(attrsChanged ? { $inc: { version: 1 } } : {}) },
        { new: true, runValidators: true },
      )
      .select('+attributes')
      .lean();
    return updated;
  }

  async setStatus(id: string, status: CharacterStatus) {
    const doc = await this.model.findByIdAndUpdate(id, { status }, { new: true }).select('+attributes').lean();
    if (!doc) throw new NotFoundException({ error: 'CHARACTER_NOT_FOUND' });
    return doc;
  }

  async remove(id: string) {
    const res = await this.model.deleteOne({ _id: id });
    if (!res.deletedCount) throw new NotFoundException({ error: 'CHARACTER_NOT_FOUND' });
  }

  // ---- Uso interno do jogo (nunca exposto por controller) ----
  /** Pool de sorteio: somente id e raridade de personagens aprovados. Sem atributos. */
  async getApprovedPool(): Promise<PoolEntry[]> {
    const docs = await this.model.find({ status: 'approved' }).select('rarity').lean();
    return docs.map((d) => ({ id: String(d._id), rarity: d.rarity }));
  }

  /**
   * Vitrine pública para a roleta: nome/obra/raridade/imagem dos aprovados, SEM id e SEM atributos.
   * Cache curto em memória para não consultar o banco a cada partida.
   */
  private showcaseCache: { at: number; data: { name: string; anime: string; rarity: Rarity; imageUrl: string | null }[] } | null = null;
  async showcase() {
    if (this.showcaseCache && Date.now() - this.showcaseCache.at < 60_000) return this.showcaseCache.data;
    const docs = await this.model.find({ status: 'approved' }).select('name anime rarity imageUrl -_id').limit(500).lean();
    const data = docs.map((d) => ({ name: d.name, anime: d.anime, rarity: d.rarity, imageUrl: d.imageUrl ?? null }));
    this.showcaseCache = { at: Date.now(), data };
    return data;
  }

  /** Dados visíveis ao jogador no momento do sorteio. */
  async getPublicFields(id: string) {
    const doc = await this.model.findById(id).select('name anime rarity imageUrl').lean();
    if (!doc) throw new NotFoundException({ error: 'CHARACTER_NOT_FOUND' });
    return doc;
  }

  /** Versão em lote (1 consulta) para montar a visão do jogador. Apenas campos públicos. */
  async getPublicFieldsMany(ids: string[]) {
    if (!ids.length) return new Map<string, { name: string; anime: string; rarity: Rarity; imageUrl: string | null }>();
    const docs = await this.model.find({ _id: { $in: ids } }).select('name anime rarity imageUrl').lean();
    return new Map(docs.map((d) => [String(d._id), { name: d.name, anime: d.anime, rarity: d.rarity, imageUrl: d.imageUrl ?? null }]));
  }

  /** Revelação: só deve ser chamado pelo serviço de partida APÓS o encerramento. */
  async revealAttributes(ids: string[]): Promise<Map<string, { attributes: AttributeValues; version: number }>> {
    const docs = await this.model.find({ _id: { $in: ids } }).select('+attributes version').lean();
    return new Map(docs.map((d) => [String(d._id), { attributes: d.attributes, version: d.version }]));
  }
}

function sortedAttrs(a: AttributeValues | object) {
  return Object.entries(a).sort(([x], [y]) => x.localeCompare(y));
}
