import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type Role = 'player' | 'admin';

@Schema({ timestamps: true })
export class User {
  // Convidados não têm e-mail nem senha; o índice é parcial para permitir vários sem e-mail.
  @Prop({ type: String, lowercase: true, trim: true, default: undefined })
  email?: string;

  @Prop({ required: true, unique: true, trim: true, minlength: 3, maxlength: 24 })
  nickname!: string;

  @Prop({ type: String, select: false, default: undefined })
  passwordHash?: string;

  @Prop({ required: true, default: false })
  guest!: boolean;

  @Prop({ required: true, enum: ['player', 'admin'], default: 'player' })
  role!: Role;
}
export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);
UserSchema.index({ email: 1 }, { name: 'email_unique_partial', unique: true, partialFilterExpression: { email: { $type: 'string' } } });
/** Índice antigo (único e não parcial) impediria mais de um convidado; é removido na inicialização. */
export const LEGACY_EMAIL_INDEX = 'email_1';
