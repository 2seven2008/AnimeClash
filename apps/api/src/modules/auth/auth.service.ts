import { ConflictException, Injectable, Logger, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { randomInt } from 'node:crypto';
import { GuestDto, LoginDto, RegisterDto } from './auth.dto';
import { hashPassword, verifyPassword } from './password';
import { LEGACY_EMAIL_INDEX, User, UserDocument } from './user.schema';

export interface AuthPayload {
  sub: string;
  role: 'player' | 'admin';
  nick: string;
}

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly log = new Logger(AuthService.name);
  constructor(@InjectModel(User.name) private readonly users: Model<UserDocument>, private readonly jwt: JwtService) {}

  async onModuleInit() {
    try {
      await this.users.collection.dropIndex(LEGACY_EMAIL_INDEX);
      this.log.log(`Índice legado ${LEGACY_EMAIL_INDEX} removido`);
    } catch { /* não existe: nada a fazer */ }
  }

  async register(dto: RegisterDto) {
    const exists = await this.users.exists({ $or: [{ email: dto.email.toLowerCase() }, { nickname: dto.nickname }] });
    if (exists) throw new ConflictException({ error: 'USER_EXISTS' });
    // Role SEMPRE 'player' no cadastro público. Admin só via script create-admin.
    const user = await this.users.create({
      email: dto.email,
      nickname: dto.nickname,
      passwordHash: await hashPassword(dto.password),
      role: 'player',
    });
    return this.issue(user);
  }

  /** Convidado: só apelido. Se já estiver em uso, ganha um sufixo numérico aleatório. Sempre 'player'. */
  async guest(dto: GuestDto) {
    for (let attempt = 0; attempt < 6; attempt++) {
      const nickname = attempt === 0 ? dto.nickname : `${dto.nickname}-${randomInt(100, 10_000)}`;
      if (await this.users.exists({ nickname })) continue;
      try {
        return this.issue(await this.users.create({ nickname, guest: true, role: 'player' }));
      } catch (e) {
        if ((e as { code?: number }).code !== 11000) throw e; // corrida: outro pegou o apelido
      }
    }
    throw new ConflictException({ error: 'USER_EXISTS' });
  }

  async login(dto: LoginDto) {
    const user = await this.users.findOne({ email: dto.email.toLowerCase() }).select('+passwordHash');
    // Mesma resposta para e-mail inexistente e senha errada.
    if (!user?.passwordHash || !(await verifyPassword(dto.password, user.passwordHash))) {
      throw new UnauthorizedException({ error: 'INVALID_CREDENTIALS' });
    }
    return this.issue(user);
  }

  private async issue(user: UserDocument) {
    const payload: AuthPayload = { sub: String(user._id), role: user.role, nick: user.nickname };
    return { accessToken: await this.jwt.signAsync(payload), user: { id: payload.sub, nickname: user.nickname } };
  }
}
