import { randomInt } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ATTRIBUTES, Attribute, DEFAULT_EFFECTS, EffectsConfig, MatchResultView, PlacedCharacter, RoomView, TOTAL_ROUNDS } from '@anime-rank/shared';
import { DomainError } from '../../domain/errors';
import { GameRoom, NO_TIMING, RoomSettings, Visibility } from '../../domain/match/game-room';
import { timingFrom } from '../config/game-config.service';
import { AuditService } from '../audit/audit.service';
import { CharactersService } from '../characters/characters.service';
import { GameConfigService } from '../config/game-config.service';
import { GAME_STORE, GameStore } from './game.store';

export const GAME_OPTIONS = Symbol('GAME_OPTIONS');
export interface GameOptions { graceMs: number; matchmakingSize: number; matchmakingRoundSeconds: number | null }
export interface Actor { id: string; nick: string }

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem 0/O/1/I
const genCode = () => Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

export const normalizeCode = (c: string) => c.trim().toUpperCase();

/**
 * Orquestra casos de uso. Toda mutação: lock da sala -> carrega snapshot -> regra de domínio
 * -> (se encerrou) revela e calcula -> salva -> notifica. O servidor é a única autoridade.
 */
@Injectable()
export class GameService implements OnModuleDestroy {
  private readonly logger = new Logger('Game');
  /** 'room' (code) | 'removed' ({code, playerIds, reason}) */
  readonly changes = new EventEmitter();
  private readonly timers = new Map<string, NodeJS.Timeout>();

  constructor(
    @Inject(GAME_STORE) private readonly store: GameStore,
    @Inject(GAME_OPTIONS) private readonly opts: GameOptions,
    private readonly characters: CharactersService,
    private readonly config: GameConfigService,
    private readonly audit: AuditService,
  ) {}

  onModuleDestroy() { for (const t of this.timers.values()) clearTimeout(t); this.timers.clear(); }

  // ---------- casos de uso ----------
  async createRoom(user: Actor, settings: RoomSettings, visibility: Visibility = 'private'): Promise<string> {
    await this.assertFree(user.id);
    for (let attempt = 0; attempt < 10; attempt++) {
      const code = genCode();
      const created = await this.store.withLock(`room:${code}`, async () => {
        if (await this.store.load(code)) return false;
        await this.store.save(GameRoom.create(code, { id: user.id, nickname: user.nick }, settings, visibility, Date.now()).snapshot());
        return true;
      });
      if (created) { await this.store.setActiveRoom(user.id, code); this.changes.emit('room', code); return code; }
    }
    throw new Error('Não foi possível gerar código de sala');
  }

  async joinRoom(user: Actor, rawCode: string): Promise<string> {
    const code = normalizeCode(rawCode);
    if ((await this.store.getActiveRoom(user.id)) !== code) await this.assertFree(user.id);
    await this.mutate(code, (r) => r.join(user.id, user.nick, Date.now()));
    await this.store.setActiveRoom(user.id, code);
    return code;
  }

  async leave(userId: string): Promise<void> {
    const code = await this.store.getActiveRoom(userId);
    if (!code) return;
    await this.store.withLock(`room:${code}`, async () => {
      await this.store.setActiveRoom(userId, null);
      const snap = await this.store.load(code);
      if (!snap) return;
      const room = GameRoom.fromSnapshot(snap);
      if (!room.isMember(userId)) return;
      room.leave(userId, Date.now());
      if (room.isEmpty) await this.store.delete(code);
      else { await this.settle(room); await this.store.save(room.snapshot()); this.schedule(room); }
      this.changes.emit('removed', { code, playerIds: [userId], reason: 'left' });
      if (!room.isEmpty) this.changes.emit('room', code);
    });
  }

  async kick(hostId: string, targetId: string): Promise<void> {
    const code = await this.requireActive(hostId);
    await this.mutate(code, (r) => r.kick(hostId, targetId));
    await this.store.setActiveRoom(targetId, null);
    this.changes.emit('removed', { code, playerIds: [targetId], reason: 'kicked' });
  }

  async closeRoom(hostId: string): Promise<void> {
    const code = await this.requireActive(hostId);
    await this.store.withLock(`room:${code}`, async () => {
      const snap = await this.store.load(code);
      if (!snap) throw new DomainError('ROOM_NOT_FOUND');
      const room = GameRoom.fromSnapshot(snap);
      room.assertHost(hostId);
      if (room.phase === 'playing') throw new DomainError('WRONG_PHASE');
      const ids = room.playerList.map((p) => p.id);
      await this.store.delete(code);
      await Promise.all(ids.map((id) => this.store.setActiveRoom(id, null)));
      this.clearTimer(code);
      this.changes.emit('removed', { code, playerIds: ids, reason: 'closed' });
    });
  }

  async updateSettings(hostId: string, settings: RoomSettings): Promise<void> {
    const code = await this.requireActive(hostId);
    await this.mutate(code, (r) => r.updateSettings(hostId, settings));
  }

  async start(hostId: string): Promise<void> {
    const code = await this.requireActive(hostId);
    const [pool, cfg] = await Promise.all([this.characters.getApprovedPool(), this.config.get()]);
    // Efeitos ficam fixados na partida: mudar o painel admin não afeta partidas em andamento.
    const effects = cfg.effects ?? DEFAULT_EFFECTS;
    const timing = cfg.effects ? timingFrom(cfg.effects) : NO_TIMING;
    await this.mutate(code, (r) => r.start(hostId, pool, cfg.rarityWeights, Date.now(), timing, effects));
    this.logger.log(JSON.stringify({ event: 'match.started', code }));
  }

  async place(userId: string, requestId: string, drawId: string, attribute: string): Promise<{ duplicate: boolean }> {
    const code = await this.requireActive(userId);
    return this.mutate(code, (r) => r.place(userId, requestId, drawId, attribute, Date.now()));
  }

  // ---------- presença ----------
  async connect(userId: string): Promise<string | null> {
    const code = await this.store.getActiveRoom(userId);
    if (!code) return null;
    try { await this.mutate(code, (r) => r.markConnection(userId, true, Date.now())); return code; }
    catch (e) { if (isDomain(e, 'ROOM_NOT_FOUND') || isDomain(e, 'NOT_MEMBER')) { await this.store.setActiveRoom(userId, null); return null; } throw e; }
  }

  async disconnect(userId: string): Promise<void> {
    const code = await this.store.getActiveRoom(userId);
    if (!code) return;
    await this.mutate(code, (r) => r.markConnection(userId, false, Date.now())).catch((e) => { if (!(e instanceof DomainError)) throw e; });
  }

  async getActiveCode(userId: string): Promise<string | null> {
    const code = await this.store.getActiveRoom(userId);
    if (!code) return null;
    const snap = await this.store.load(code);
    return snap?.players.some((p) => p.id === userId) ? code : null;
  }

  // ---------- visões (única saída de dados de sala para clientes) ----------
  async viewsFor(code: string): Promise<Map<string, RoomView>> {
    const snap = await this.store.load(code);
    if (!snap) throw new DomainError('ROOM_NOT_FOUND');
    const room = GameRoom.fromSnapshot(snap);
    const ids = new Set<string>();
    for (const p of room.playerList) {
      p.board.activeDraw && ids.add(p.board.activeDraw.characterId);
      Object.values(p.board.snapshot()).forEach((c) => c && ids.add(c));
    }
    room.result?.players.forEach((p) => Object.values(p.slots).forEach((s) => ids.add(s.characterId)));
    const info = await this.characters.getPublicFieldsMany([...ids]);
    const out = new Map<string, RoomView>();
    for (const p of room.playerList) out.set(p.id, this.buildView(room, p.id, info));
    return out;
  }

  async viewFor(code: string, playerId: string): Promise<RoomView> {
    const v = (await this.viewsFor(code)).get(playerId);
    if (!v) throw new DomainError('NOT_MEMBER');
    return v;
  }

  private buildView(room: GameRoom, me: string, info: Map<string, PlacedCharacter>): RoomView {
    const pub = (id: string): PlacedCharacter => {
      const c = info.get(id);
      return c ? { name: c.name, anime: c.anime, rarity: c.rarity, imageUrl: c.imageUrl } : { name: '???', anime: '???', rarity: 'comum', imageUrl: null };
    };
    const boardView = (snap: Record<Attribute, string | null>) =>
      Object.fromEntries(ATTRIBUTES.map((a: Attribute) => [a, snap[a] ? pub(snap[a]!) : null])) as RoomView['me']['board'];
    const myBoard = room.boardOf(me);
    const draw = myBoard.activeDraw;
    const nick = new Map(room.playerList.map((p) => [p.id, p.nickname]));
    let result: MatchResultView | null = null;
    if (room.result) {
      result = {
        winnerIds: room.result.winnerIds, isDraw: room.result.isDraw,
        verification: { matchId: room.matchId, commitment: room.commitment!, seed: room.seedHex! },
        players: room.result.players.map((p) => ({
          playerId: p.playerId, nickname: nick.get(p.playerId) ?? '?', sum: p.sum, average: p.average, rank: p.rank, categoriesWon: p.categoriesWonList,
          slots: Object.fromEntries(ATTRIBUTES.map((a) => [a, { character: pub(p.slots[a].characterId), value: p.slots[a].value }])) as MatchResultView['players'][number]['slots'],
        })),
      };
    }
    return {
      code: room.code, phase: room.phase, hostId: room.hostId, settings: room.settings, commitment: room.commitment,
      round: room.round, totalRounds: TOTAL_ROUNDS, roundEndsAt: room.roundEndsAt, serverNow: Date.now(),
      timeline: room.timeline,
      effects: (room.presentation as EffectsConfig | null) ?? DEFAULT_EFFECTS,
      players: room.playerList.map((p) => ({
        id: p.id, nickname: p.nickname, connected: p.connected, isHost: p.id === room.hostId,
        filled: Object.values(p.board.snapshot()).filter(Boolean).length,
        placedThisRound: room.phase === 'playing' && !p.board.activeDraw,
        board: boardView(p.board.snapshot()),
        current: p.board.activeDraw ? pub(p.board.activeDraw.characterId) : null,
      })),
      me: {
        id: me,
        draw: draw ? { drawId: draw.drawId, ...pub(draw.characterId) } : null,
        board: boardView(myBoard.snapshot()),
        freeSlots: myBoard.freeSlots(),
      },
      result, // null até o encerramento: atributos e semente só existem aqui depois do fim
    };
  }

  // ---------- internos ----------
  private async mutate<T>(code: string, fn: (room: GameRoom) => T): Promise<T> {
    return this.store.withLock(`room:${code}`, async () => {
      const snap = await this.store.load(code);
      if (!snap) throw new DomainError('ROOM_NOT_FOUND');
      const room = GameRoom.fromSnapshot(snap);
      const out = fn(room);
      await this.settle(room);
      await this.store.save(room.snapshot());
      this.schedule(room);
      this.changes.emit('room', code);
      return out;
    });
  }

  /** Partida encerrada sem resultado => revela atributos, calcula, audita. Tudo dentro do lock. */
  private async settle(room: GameRoom): Promise<void> {
    if (room.phase !== 'finished' || room.result) return;
    const [revealed, cfg] = await Promise.all([this.characters.revealAttributes(room.characterIdsInPlay()), this.config.get()]);
    room.finalize(revealed, cfg.rankThresholds, Date.now());
    void this.audit.record(room);
    this.logger.log(JSON.stringify({ event: 'match.finished', code: room.code, matchId: room.matchId }));
  }

  private async assertFree(playerId: string): Promise<void> {
    const code = await this.store.getActiveRoom(playerId);
    if (!code) return;
    const snap = await this.store.load(code);
    if (snap && snap.phase !== 'finished' && snap.players.some((p) => p.id === playerId)) throw new DomainError('ALREADY_IN_ROOM');
    await this.store.setActiveRoom(playerId, null);
  }

  private async requireActive(userId: string): Promise<string> {
    const code = await this.store.getActiveRoom(userId);
    if (!code) throw new DomainError('NO_ACTIVE_ROOM');
    return code;
  }

  private schedule(room: GameRoom): void {
    this.clearTimer(room.code);
    const wake = room.nextWakeAt(this.opts.graceMs);
    if (wake === null) return;
    const t = setTimeout(() => void this.tick(room.code), Math.max(0, wake - Date.now()) + 20);
    t.unref?.();
    this.timers.set(room.code, t);
  }
  private clearTimer(code: string) { const t = this.timers.get(code); if (t) clearTimeout(t); this.timers.delete(code); }

  private async tick(code: string): Promise<void> {
    try { await this.mutate(code, (r) => r.resolveTimeouts(Date.now(), this.opts.graceMs)); }
    catch (e) { if (!(e instanceof DomainError)) this.logger.error(JSON.stringify({ event: 'tick.failed', code, message: (e as Error).message })); }
  }
}

function isDomain(e: unknown, c: string) { return e instanceof DomainError && e.code === c; }
