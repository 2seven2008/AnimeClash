import { BadRequestException, HttpException, Logger, OnModuleInit } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayDisconnect, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { EVENTS, Ack } from '@anime-rank/shared';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { Server, Socket } from 'socket.io';
import { DomainError } from '../../domain/errors';
import { AuthPayload } from '../auth/auth.service';
import { JoinRoomDto, KickDto, PlaceDto, RoomSettingsDto } from './game.dto';
import { Actor, GameService } from './game.service';
import { MatchmakingService } from './matchmaking.service';

const RATE = { capacity: 20, refillPerSec: 5 }; // rajada de 20 eventos, 5/s sustentado

interface SocketData { user?: Actor; tokens: number; last: number }

function parse<T extends object>(cls: new () => T, data: unknown): T {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new BadRequestException('INVALID_PAYLOAD');
  const inst = plainToInstance(cls, data);
  if (validateSync(inst, { whitelist: true, forbidNonWhitelisted: true }).length) throw new BadRequestException('INVALID_PAYLOAD');
  return inst;
}

@WebSocketGateway({ cors: { origin: process.env.WEB_ORIGIN?.split(',').map((o) => o.trim()).filter(Boolean) ?? false }, maxHttpBufferSize: 10_000 })
export class GameGateway implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit {
  @WebSocketServer() server!: Server;
  private readonly logger = new Logger('Gateway');

  constructor(private readonly jwt: JwtService, private readonly game: GameService, private readonly mm: MatchmakingService) {}

  onModuleInit() {
    this.game.changes.on('room', (code: string) => void this.pushRoom(code));
    this.game.changes.on('removed', (e: { code: string; playerIds: string[]; reason: string }) => {
      for (const id of e.playerIds) this.server.to(`u:${id}`).emit(EVENTS.roomClosed, { code: e.code, reason: e.reason });
    });
  }

  // ---------- conexão ----------
  async handleConnection(client: Socket) {
    const data = client.data as SocketData;
    data.tokens = RATE.capacity; data.last = Date.now();
    try {
      const token = (client.handshake.auth as { token?: unknown })?.token;
      if (typeof token !== 'string') throw new Error('no token');
      const p = await this.jwt.verifyAsync<AuthPayload>(token);
      data.user = { id: p.sub, nick: p.nick };
    } catch {
      client.emit('exception', { error: 'UNAUTHORIZED' });
      client.disconnect(true);
      return;
    }
    await client.join(`u:${data.user.id}`);
    try { await this.game.connect(data.user.id); } catch (e) { this.logger.error(JSON.stringify({ event: 'connect.failed', message: (e as Error).message })); }
  }

  async handleDisconnect(client: Socket) {
    const user = (client.data as SocketData).user;
    if (!user) return;
    const remaining = await this.server.in(`u:${user.id}`).fetchSockets();
    if (remaining.length > 0) return; // ainda há outra aba conectada
    await this.mm.leave(user.id).catch(() => undefined);
    await this.game.disconnect(user.id).catch(() => undefined);
  }

  // ---------- eventos ----------
  @SubscribeMessage(EVENTS.roomCreate)
  create(@ConnectedSocket() c: Socket, @MessageBody() body: unknown) {
    return this.run(c, async (u) => {
      const dto = parse(RoomSettingsDto, body);
      return { code: await this.game.createRoom(u, { maxPlayers: dto.maxPlayers, roundSeconds: dto.roundSeconds ?? null }) };
    });
  }
  @SubscribeMessage(EVENTS.roomJoin)
  join(@ConnectedSocket() c: Socket, @MessageBody() body: unknown) {
    return this.run(c, async (u) => ({ code: await this.game.joinRoom(u, parse(JoinRoomDto, body).code) }));
  }
  @SubscribeMessage(EVENTS.roomLeave)
  leave(@ConnectedSocket() c: Socket) { return this.run(c, async (u) => { await this.mm.leave(u.id); await this.game.leave(u.id); return {}; }); }
  @SubscribeMessage(EVENTS.roomKick)
  kick(@ConnectedSocket() c: Socket, @MessageBody() body: unknown) { return this.run(c, async (u) => { await this.game.kick(u.id, parse(KickDto, body).playerId); return {}; }); }
  @SubscribeMessage(EVENTS.roomStart)
  start(@ConnectedSocket() c: Socket) { return this.run(c, async (u) => { await this.game.start(u.id); return {}; }); }
  @SubscribeMessage(EVENTS.roomClose)
  close(@ConnectedSocket() c: Socket) { return this.run(c, async (u) => { await this.game.closeRoom(u.id); return {}; }); }
  @SubscribeMessage(EVENTS.roomSettings)
  settings(@ConnectedSocket() c: Socket, @MessageBody() body: unknown) {
    return this.run(c, async (u) => {
      const dto = parse(RoomSettingsDto, body);
      await this.game.updateSettings(u.id, { maxPlayers: dto.maxPlayers, roundSeconds: dto.roundSeconds ?? null });
      return {};
    });
  }
  @SubscribeMessage(EVENTS.roomResync)
  resync(@ConnectedSocket() c: Socket) { return this.run(c, async (u) => { await this.pushUser(u.id); return {}; }); }
  @SubscribeMessage(EVENTS.gamePlace)
  place(@ConnectedSocket() c: Socket, @MessageBody() body: unknown) {
    return this.run(c, async (u) => {
      const dto = parse(PlaceDto, body);
      return this.game.place(u.id, dto.requestId, dto.drawId, dto.attribute);
    });
  }
  @SubscribeMessage(EVENTS.queueJoin)
  queueJoin(@ConnectedSocket() c: Socket) { return this.run(c, async (u) => { await this.mm.join(u); return {}; }); }
  @SubscribeMessage(EVENTS.queueLeave)
  queueLeave(@ConnectedSocket() c: Socket) { return this.run(c, async (u) => { await this.mm.leave(u.id); return {}; }); }

  // ---------- internos ----------
  /** Autenticação + rate limit + tratamento centralizado de erros. Sempre responde com Ack. */
  private async run<T extends object>(client: Socket, fn: (u: Actor) => Promise<T>): Promise<Ack<T>> {
    const data = client.data as SocketData;
    if (!data.user) return { ok: false, error: 'UNAUTHORIZED' };
    const now = Date.now();
    data.tokens = Math.min(RATE.capacity, data.tokens + ((now - data.last) / 1000) * RATE.refillPerSec);
    data.last = now;
    if (data.tokens < 1) return { ok: false, error: 'RATE_LIMITED' };
    data.tokens -= 1;
    try { return { ok: true, ...(await fn(data.user)) }; }
    catch (e) {
      if (e instanceof DomainError) return { ok: false, error: e.code };
      if (e instanceof HttpException) return { ok: false, error: 'INVALID_PAYLOAD' };
      this.logger.error(JSON.stringify({ event: 'handler.failed', message: (e as Error).message }));
      return { ok: false, error: 'INTERNAL_ERROR' };
    }
  }

  private async pushRoom(code: string) {
    try {
      for (const [id, view] of await this.game.viewsFor(code)) this.server.to(`u:${id}`).emit(EVENTS.roomState, view);
    } catch (e) { if (!(e instanceof DomainError)) this.logger.error(JSON.stringify({ event: 'push.failed', message: (e as Error).message })); }
  }

  private async pushUser(userId: string) {
    const code = await this.game.getActiveCode(userId);
    if (!code) { this.server.to(`u:${userId}`).emit(EVENTS.roomClosed, { code: null, reason: 'none' }); return; }
    this.server.to(`u:${userId}`).emit(EVENTS.roomState, await this.game.viewFor(code, userId));
  }
}
