import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ATTRIBUTES, AttributeValues, RARITIES, Rarity } from '@anime-rank/shared';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';

export type CharacterStatus = 'draft' | 'review' | 'approved';

const numField = { type: Number, required: true, min: 0, max: 100, validate: Number.isInteger };
const AttributesSchema = new MongooseSchema(
  Object.fromEntries(ATTRIBUTES.map((a) => [a, numField])),
  { _id: false },
);

@Schema({ timestamps: true })
export class Character {
  @Prop({ required: true, trim: true, maxlength: 120 }) name!: string;
  @Prop({ required: true, trim: true, maxlength: 120, index: true }) anime!: string;
  @Prop({ default: '', maxlength: 2000 }) description!: string;
  /** Imagem separada dos dados: apenas URL/chave de asset, substituível sem tocar no personagem. */
  @Prop({ type: String, default: null }) imageUrl!: string | null;
  @Prop({ type: String, default: null }) imageLicense!: string | null;
  @Prop({ required: true, enum: RARITIES, index: true }) rarity!: Rarity;
  @Prop({ type: [String], default: [] }) tags!: string[];
  @Prop({ type: [String], default: [] }) categories!: string[];
  @Prop({ required: true, enum: ['draft', 'review', 'approved'], default: 'draft', index: true }) status!: CharacterStatus;
  /** Incrementa a cada alteração de atributos; partidas guardam snapshot ao revelar. */
  @Prop({ default: 1 }) version!: number;

  /** select:false => NUNCA retorna em consultas comuns; só com .select('+attributes'). */
  @Prop({ type: AttributesSchema, required: true, select: false })
  attributes!: AttributeValues;
}
export type CharacterDocument = HydratedDocument<Character>;
export const CharacterSchema = SchemaFactory.createForClass(Character);
CharacterSchema.index({ name: 1, anime: 1 }, { unique: true });
