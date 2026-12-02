import { DurableObject } from 'cloudflare:workers';
import { MAX_CLIENT_MESSAGE_BYTES, PlacedCharacter, parseClientMessage } from '@anime-rank/shared';
import { EffectiveConfig, timingFrom } from '../../api/src/domain/config';
import { DomainError } from '../../api/src/domain/errors';
import { GameRoom, RoomSettings, RoomSnapshot, Visibility } from '../../api/src/domain/match/game-room';
import { buildRoomView } from '../../api/src/domain/match/view';
import { clearActiveRoom, loadConfig, loadPool, revealAttributes, saveAudit, setActiveRoom } from './d1';
import type { Env } from './env';

/** Usuário já autenticado pelo Worker (o DO nunca é alcançável direto da internet). */
export interface Member { id: string; nick: string }
interface Attachment { uid: string; nick: string; tokens: number; last: number }

const RATE = { capacity: 20, refillPerSec: 5 }; // rajada de 20 mensagens, 5/s sustentado (igual ao gateway antigo)

/**
 * Uma sala = um Durable Object. Ele é a única autoridade sobre a partida: guarda o estado em memória
 * (e no armazenamento do DO a cada mudança), valida cada ação e envia a cada jogador só a visão dele.
 * Usa a API de hibernação de WebSocket: sala parada não consome duração.
 */
export class RoomDO extends DurableObject<Env> {
  private room: GameRoom | null = null;
  private info: Record<string, PlacedCharacter> = {};
  private cfg: EffectiveConfig | null = null;
  private loaded = false;
  private chain: Promise<unknown> = Promise.resolve();

  // ------------------------------------------------------------------ RPC (chamado pelo Worker/matchmaker)

  /** Cria a sala. false se o código já está em uso. */
  async create(code: string, host: Member, settings: RoomSettings, visibility: Visibility): Promise<boolean> {
    return this.exclusive(async () => {
      if (this.room) return false;
      this.room = GameRoom.create(code, { id: host.id, nickname: host.nick }, settings, visibility, Date.now());
      await setActiveRoom(this.env.DB, host.id, code);
      await this.commit();
      return true;
    });
  }

  /** Partida pública do matchmaking: cria, coloca todos e já começa. */
  async createMatch(code: string, players: Member[], roundSeconds: number | null): Promise<boolean> {
    return this.exclusive(async () => {
      if (this.room) return false;
      const [host, ...rest] = players;
      const room = GameRoom.create(code, { id: host.id, nickname: host.nick }, { maxPlayers: players.length, roundSeconds }, 'public', Date.now());
      for (const p of rest) room.join(p.id, p.nick, Date.now());
      await this.startMatch(room, host.id);
      this.room = room;
      await this.env.DB.batch(players.map((p) => this.env.DB.prepare('INSERT INTO active_rooms (user_id, code) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET code = excluded.code').bind(p.id, code)));
      await this.commit();
      return true;
    });
  }

  async isMember(userId: string): Promise<boolean> {
    return this.exclusive(async () => !!this.room?.isMember(userId));
  }

  /** Sair da sala sem WebSocket (ex.: entrou na fila de partida pública). */
  async leaveUser(userId: string): Promise<void> {
    await this.exclusive(() => this.leave(userId));
  }

  // ------------------------------------------------------------------ WebSocket

  async fetch(req: Request): Promise<Response> {
    const uid = req.headers.get('X-User-Id')!;
    const nick = req.headers.get('X-User-Nick')!;
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [uid]);
    server.serializeAttachment({ uid, nick, tokens: RATE.capacity, last: Date.now() } satisfies Attachment);
    try {
      await this.exclusive(async () => {
        if (!this.room) throw new DomainError('ROOM_NOT_FOUND');
        const wasMember = this.room.isMember(uid);
        this.room.join(uid, nick, Date.now()); // membro = reconexão; novo = entra (só no lobby, se houver vaga)
        if (!wasMember) await setActiveRoom(this.env.DB, uid, this.room.code);
        await this.commit();
      });
    } catch (e) {
      const error = e instanceof DomainError ? e.code : 'INTERNAL_ERROR';
      if (!(e instanceof DomainError)) console.error(JSON.stringify({ event: 'ws.join_failed', message: (e as Error).message }));
      server.send(JSON.stringify({ t: 'room:closed', d: { code: null, reason: error } }));
      server.close(4000, error);
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string' || message.length > MAX_CLIENT_MESSAGE_BYTES) { ws.close(1009, 'MESSAGE_TOO_BIG'); return; }
    const att = ws.deserializeAttachment() as Attachment;
    const msg = parseClientMessage(message);
    const reply = (body: object) => ws.send(JSON.stringify({ id: msg.id, ...body }));

    const now = Date.now();
    att.tokens = Math.min(RATE.capacity, att.tokens + ((now - att.last) / 1000) * RATE.refillPerSec);
    att.last = now;
    if (att.tokens < 1) { ws.serializeAttachment(att); reply({ ok: false, error: 'RATE_LIMITED' }); return; }
    att.tokens -= 1;
    ws.serializeAttachment(att);

    if (!msg.ok) { reply({ ok: false, error: msg.error }); return; }
    if (msg.event === 'ping') { reply({ ok: true, serverNow: now }); return; } // RTT: não toca no estado

    try {
      const data = await this.exclusive(() => this.handle({ id: att.uid, nick: att.nick }, msg.event, msg.payload, ws));
      reply({ ok: true, ...data });
    } catch (e) {
      if (e instanceof DomainError) { reply({ ok: false, error: e.code }); return; }
      console.error(JSON.stringify({ event: 'ws.handler_failed', t: msg.event, message: (e as Error).message }));
      reply({ ok: false, error: 'INTERNAL_ERROR' });
    } finally {
      console.log(JSON.stringify({ event: 'ws.action', t: msg.event, ms: Date.now() - now })); // tempo de servidor (não é RTT)
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> { await this.onDisconnect(ws); }
  async webSocketError(ws: WebSocket): Promise<void> { await this.onDisconnect(ws); }

  /** Alarme do DO: tempo da rodada acabou ou desconectado passou da tolerância. Sobrevive a reinícios. */
  async alarm(): Promise<void> {
    await this.exclusive(async () => {
      if (!this.room) return;
      this.room.resolveTimeouts(Date.now(), this.graceMs());
      await this.commit();
    });
  }

  // ------------------------------------------------------------------ casos de uso

  private async handle(u: Member, event: string, payload: unknown, ws: WebSocket): Promise<object> {
    const room = this.requireRoom();
    const now = Date.now();
    switch (event) {
      case 'room:resync': this.sendView(u.id, [ws]); return {};
      case 'room:leave': await this.leave(u.id); return {};
      case 'room:settings': {
        const s = payload as { maxPlayers: number; roundSeconds?: number | null };
        room.updateSettings(u.id, { maxPlayers: s.maxPlayers, roundSeconds: s.roundSeconds ?? null });
        break;
      }
      case 'room:kick': {
        const target = (payload as { playerId: string }).playerId;
        room.kick(u.id, target);
        await clearActiveRoom(this.env.DB, [target], room.code);
        this.notifyRemoved([target], 'kicked');
        break;
      }
      case 'room:start': await this.startMatch(room, u.id); break;
      case 'room:rematch': room.backToLobby(u.id); this.info = {}; break;
      case 'room:close': {
        room.assertHost(u.id);
        if (room.phase === 'playing') throw new DomainError('WRONG_PHASE');
        const ids = room.playerList.map((p) => p.id);
        await clearActiveRoom(this.env.DB, ids, room.code);
        await this.destroy();
        this.notifyRemoved(ids, 'closed');
        return {};
      }
      case 'game:place': {
        const p = payload as { requestId: string; drawId: string; attribute: string };
        const res = room.place(u.id, p.requestId, p.drawId, p.attribute, now);
        await this.commit();
        return res;
      }
      default: throw new DomainError('WRONG_PHASE');
    }
    await this.commit();
    return {};
  }

  /** Começa a partida: única leitura do D1 até o fim (pool + dados públicos + config ficam no DO). */
  private async startMatch(room: GameRoom, hostId: string): Promise<void> {
    room.assertHost(hostId);
    if (room.phase !== 'lobby') throw new DomainError('WRONG_PHASE');
    const [{ pool, info }, cfg] = await Promise.all([loadPool(this.env.DB), loadConfig(this.env.DB)]);
    room.start(hostId, pool, cfg.rarityWeights, Date.now(), timingFrom(cfg.effects), cfg.effects);
    this.info = info;
    this.cfg = cfg;
    await this.ctx.storage.put({ info, cfg });
  }

  private async leave(uid: string): Promise<void> {
    const room = this.room;
    if (!room?.isMember(uid)) { await this.env.DB.prepare('DELETE FROM active_rooms WHERE user_id = ?').bind(uid).run(); return; }
    room.leave(uid, Date.now());
    await clearActiveRoom(this.env.DB, [uid], room.code);
    this.notifyRemoved([uid], 'left');
    if (room.isEmpty) await this.destroy();
    else await this.commit();
  }

  private async onDisconnect(ws: WebSocket): Promise<void> {
    try { ws.close(1000); } catch { /* já fechado */ }
    const { uid } = ws.deserializeAttachment() as Attachment;
    const others = this.ctx.getWebSockets(uid).filter((s) => s !== ws && s.readyState === WebSocket.OPEN);
    if (others.length) return; // outra aba do mesmo jogador continua conectada
    await this.exclusive(async () => {
      if (!this.room?.isMember(uid)) return;
      this.room.markConnection(uid, false, Date.now());
      await this.commit();
    });
  }

  // ------------------------------------------------------------------ infraestrutura

  /**
   * Executa uma operação por vez. O DO já é single-thread, mas awaits de D1 deixariam outra mensagem
   * entrar no meio; esta fila mantém cada ação atômica (o papel do lock do Redis no backend antigo).
   */
  private exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(async () => { await this.load(); return fn(); });
    this.chain = run.catch(() => undefined);
    return run;
  }

  private async load(): Promise<void> {
    if (this.loaded) return;
    const got = await this.ctx.storage.get<unknown>(['room', 'info', 'cfg']);
    const snap = got.get('room') as RoomSnapshot | undefined;
    this.room = snap ? GameRoom.fromSnapshot(snap) : null;
    this.info = (got.get('info') as Record<string, PlacedCharacter> | undefined) ?? {};
    this.cfg = (got.get('cfg') as EffectiveConfig | undefined) ?? null;
    this.loaded = true;
  }

  private requireRoom(): GameRoom {
    if (!this.room) throw new DomainError('ROOM_NOT_FOUND');
    return this.room;
  }

  /** Fecha a partida se acabou, persiste, agenda o alarme e envia a visão de cada um. */
  private async commit(): Promise<void> {
    const room = this.requireRoom();
    if (room.phase === 'finished' && !room.result) {
      const revealed = await revealAttributes(this.env.DB, room.characterIdsInPlay());
      room.finalize(revealed, this.cfg!.rankThresholds, Date.now());
      await this.audit(room);
    }
    await this.ctx.storage.put('room', room.snapshot());
    const wake = room.nextWakeAt(this.graceMs());
    if (wake !== null) await this.ctx.storage.setAlarm(wake);
    else await this.ctx.storage.deleteAlarm();
    for (const p of room.playerList) this.sendView(p.id);
  }

  /** Falha de auditoria não derruba a partida: o resultado já está salvo no DO. */
  private async audit(room: GameRoom): Promise<void> {
    try {
      const r = room.toAuditRecord();
      const nick = new Map(r.players.map((p) => [p.id, p.nickname]));
      const winners = new Set(r.result!.winnerIds);
      await saveAudit(this.env.DB, {
        matchId: r.matchId, code: r.code, finishedAt: r.finishedAt!, record: r,
        players: r.result!.players.map((p) => ({ userId: p.playerId, nickname: nick.get(p.playerId) ?? '?', average: p.average, rank: p.rank, won: winners.has(p.playerId) && !r.result!.isDraw })),
      });
    } catch (e) {
      console.error(JSON.stringify({ event: 'match.audit_failed', matchId: room.matchId, message: (e as Error).message }));
    }
  }

  private sendView(uid: string, sockets = this.ctx.getWebSockets(uid)): void {
    if (!this.room || !sockets.length) return;
    const msg = JSON.stringify({ t: 'room:state', d: buildRoomView(this.room, uid, new Map(Object.entries(this.info)), Date.now()) });
    for (const s of sockets) { try { s.send(msg); } catch { /* socket caindo: o close trata */ } }
  }

  private notifyRemoved(ids: string[], reason: 'left' | 'kicked' | 'closed'): void {
    const msg = JSON.stringify({ t: 'room:closed', d: { code: this.room?.code ?? null, reason } });
    for (const id of ids) for (const s of this.ctx.getWebSockets(id)) { try { s.send(msg); s.close(1000, reason); } catch { /* já fechado */ } }
  }

  private async destroy(): Promise<void> {
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    this.room = null; this.info = {}; this.cfg = null;
  }

  private graceMs(): number { return Number(this.env.DISCONNECT_GRACE_SECONDS ?? 30) * 1000; }
}
