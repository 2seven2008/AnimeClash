import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { CharactersModule } from '../characters/characters.module';
import { GameConfigModule } from '../config/game-config.module';
import { GameController } from './game.controller';
import { GameGateway } from './game.gateway';
import { GAME_OPTIONS, GameService } from './game.service';
import { GAME_STORE, InMemoryGameStore } from './game.store';
import { MatchmakingService } from './matchmaking.service';
import { RedisGameStore } from './redis-game-store';

@Module({
  imports: [AuthModule, AuditModule, CharactersModule, GameConfigModule],
  controllers: [GameController],
  providers: [
    {
      provide: GAME_STORE,
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => {
        const url = cfg.get<string>('REDIS_URL');
        if (!url) {
          new Logger('GameStore').warn('REDIS_URL ausente: usando store em memória (apenas desenvolvimento, 1 instância).');
          return new InMemoryGameStore();
        }
        return new RedisGameStore(new Redis(url));
      },
    },
    {
      provide: GAME_OPTIONS,
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({
        graceMs: Number(cfg.get('DISCONNECT_GRACE_SECONDS') ?? 30) * 1000,
        matchmakingSize: Number(cfg.get('MATCHMAKING_SIZE') ?? 2),
        matchmakingRoundSeconds: Number(cfg.get('MATCHMAKING_ROUND_SECONDS') ?? 30),
      }),
    },
    GameService,
    MatchmakingService,
    GameGateway,
  ],
})
export class GameModule {}
