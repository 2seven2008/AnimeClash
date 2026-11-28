import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ timestamps: true, collection: 'game_config' })
export class GameConfig {
  @Prop({ required: true, unique: true, default: 'default' })
  key!: string;

  @Prop({ type: Object })
  rarityWeights?: Record<string, number>;

  @Prop({ type: [{ _id: false, rank: String, min: Number }], default: undefined })
  rankThresholds?: { rank: string; min: number }[];

  /** Efeitos visuais (contagem, roleta, container). Validado no serviço. */
  @Prop({ type: Object })
  effects?: Record<string, unknown>;
}
export type GameConfigDocument = HydratedDocument<GameConfig>;
export const GameConfigSchema = SchemaFactory.createForClass(GameConfig);
