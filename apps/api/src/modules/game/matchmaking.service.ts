import { Inject, Injectable, Logger } from '@nestjs/common';
import { Actor, GAME_OPTIONS, GameOptions, GameService } from './game.service';
import { GAME_STORE, GameStore } from './game.store';

@Injectable()
export class MatchmakingService {
  private readonly logger = new Logger('Matchmaking');
  constructor(
    @Inject(GAME_STORE) private readonly store: GameStore,
    @Inject(GAME_OPTIONS) private readonly opts: GameOptions,
    private readonly game: GameService,
  ) {}

  async join(user: Actor): Promise<void> {
    if (await this.game.getActiveCode(user.id)) await this.game.leave(user.id).catch(() => undefined);
    await this.store.enqueue({ id: user.id, nick: user.nick });
    await this.tryMatch();
  }

  async leave(userId: string): Promise<void> { await this.store.removeFromQueue(userId); }

  /** Forma salas públicas enquanto houver jogadores suficientes na fila. */
  async tryMatch(): Promise<string[]> {
    const codes: string[] = [];
    await this.store.withLock('mm', async () => {
      while ((await this.store.queueLength()) >= this.opts.matchmakingSize) {
        const group = await this.store.dequeue(this.opts.matchmakingSize);
        try {
          const [host, ...rest] = group;
          const code = await this.game.createRoom({ id: host.id, nick: host.nick }, { maxPlayers: group.length, roundSeconds: this.opts.matchmakingRoundSeconds }, 'public');
          for (const p of rest) await this.game.joinRoom({ id: p.id, nick: p.nick }, code);
          await this.game.start(host.id);
          codes.push(code);
        } catch (e) {
          this.logger.error(JSON.stringify({ event: 'matchmaking.failed', message: (e as Error).message }));
          return;
        }
      }
    });
    return codes;
  }
}
