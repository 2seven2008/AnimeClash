import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

/** Registro imutável de cada partida: semente, sorteios, escolhas e resultado. */
@Schema({ timestamps: true, collection: 'match_audits' })
export class MatchAudit {
  @Prop({ required: true, unique: true }) matchId!: string;
  @Prop({ required: true, index: true }) code!: string;
  @Prop({ required: true }) seed!: string;
  @Prop({ required: true }) commitment!: string;
  @Prop({ type: [Object] }) pool!: object[];
  @Prop({ type: Object }) weights!: object;
  @Prop({ type: [Object] }) draws!: object[];
  @Prop({ type: [Object] }) choices!: object[];
  @Prop({ type: Object }) result!: object;
  @Prop({ type: [{ _id: false, id: String, nickname: String }] }) players!: { id: string; nickname: string }[];
  /** Resumo achatado para histórico e ranking. */
  @Prop({ type: [{ _id: false, playerId: String, nickname: String, average: Number, rank: String, won: Boolean }], index: true })
  summary!: { playerId: string; nickname: string; average: number; rank: string; won: boolean }[];
  @Prop() startedAt!: number;
  @Prop({ index: true }) finishedAt!: number;
}
export type MatchAuditDocument = HydratedDocument<MatchAudit>;
export const MatchAuditSchema = SchemaFactory.createForClass(MatchAudit);
MatchAuditSchema.index({ 'summary.playerId': 1, finishedAt: -1 });
