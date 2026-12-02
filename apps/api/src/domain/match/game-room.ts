import { randomBytes } from 'node:crypto';
import { ATTRIBUTES, Attribute, AttributeValues, RankLetter, Rarity } from '@anime-rank/shared';
import { RankThreshold } from '../defaults';
import { commitSeed, generateSeed, rngFor } from '../draw/commit-reveal';
import { drawCharacter, PoolEntry, RarityWeights } from '../draw/weighted-draw';
import { DomainError } from '../errors';
import { computeMatchResult } from '../scoring/scoring';
import { BoardSnapshot, PlayerBoard } from './player-board';

export const TOTAL_ROUNDS = ATTRIBUTES.length; // 1 personagem por atributo => 5 rodadas
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;

export type Phase = 'lobby' | 'playing' | 'finished';
export type Visibility = 'private' | 'public';

export interface RoomSettings {
  maxPlayers: number;
  roundSeconds: number | null; // null = sem temporizador
}

export interface PlayerSnapshot {
  id: string;
  nickname: string;
  connected: boolean;
  disconnectedAt: number | null;
  board: BoardSnapshot;
}
export interface DrawLogEntry { index: number; round: number; playerId: string; characterId: string; drawId: string }
export interface ChoiceLogEntry { round: number; playerId: string; attribute: Attribute; characterId: string; auto: boolean; at: number }
export interface StoredPlayerResult {
  playerId: string;
  slots: Record<Attribute, { characterId: string; value: number; version: number }>;
  sum: number;
  average: number;
  rank: RankLetter;
  categoriesWonList: Attribute[];
}
export interface StoredResult { players: StoredPlayerResult[]; winnerIds: string[]; isDraw: boolean }

export interface RoomSnapshot {
  code: string;
  matchId: string;
  hostId: string;
  visibility: Visibility;
  settings: RoomSettings;
  phase: Phase;
  round: number;
  roundEndsAt: number | null;
  players: PlayerSnapshot[];
  seedHex: string | null; // SECRETO até o fim da partida
  commitment: string | null;
  pool: PoolEntry[] | null;
  weights: RarityWeights | null;
  drawCounter: number;
  drawLog: DrawLogEntry[];
  choiceLog: ChoiceLogEntry[];
  result: StoredResult | null;
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  /** Ausentes em snapshots antigos: tratados como "sem animação". */
  timing?: RoundTiming | null;
  timeline?: Timeline | null;
  /** Configuração visual fixada no início (opaca para o domínio). */
  presentation?: unknown;
}

export interface Revealed { attributes: AttributeValues; version: number }

/**
 * Tempos de apresentação de cada rodada. O servidor só aceita escolhas depois de `opensAt`,
 * então nenhum cliente ganha tempo pulando animações.
 */
export interface RoundTiming {
  introMs: number; // contagem antes da 1ª rodada
  rollMs: number; // roleta
  highlightMs: number; // efeito extra quando alguém tira raridade alta
  highlightRarities: Rarity[];
}
export const NO_TIMING: RoundTiming = { introMs: 0, rollMs: 0, highlightMs: 0, highlightRarities: [] };

export interface Timeline { countdownEndsAt: number | null; rollStartsAt: number; rollEndsAt: number; opensAt: number }

interface PlayerRuntime { id: string; nickname: string; connected: boolean; disconnectedAt: number | null; board: PlayerBoard }

export function validateSettings(s: RoomSettings): void {
  const okPlayers = Number.isInteger(s.maxPlayers) && s.maxPlayers >= MIN_PLAYERS && s.maxPlayers <= MAX_PLAYERS;
  const okTimer = s.roundSeconds === null || (Number.isInteger(s.roundSeconds) && s.roundSeconds >= 5 && s.roundSeconds <= 300);
  if (!okPlayers || !okTimer) throw new DomainError('INVALID_SETTINGS');
}

/** Agregado sala+partida. Regras puras; o serviço cuida de lock, persistência e I/O. */
export class GameRoom {
  private constructor(private readonly d: Omit<RoomSnapshot, 'players'>, private players: PlayerRuntime[]) {}

  static create(code: string, host: { id: string; nickname: string }, settings: RoomSettings, visibility: Visibility, now: number): GameRoom {
    validateSettings(settings);
    return new GameRoom(
      {
        code, matchId: randomBytes(8).toString('hex'), hostId: host.id, visibility, settings, phase: 'lobby', round: 0,
        roundEndsAt: null, seedHex: null, commitment: null, pool: null, weights: null, drawCounter: 0, drawLog: [],
        choiceLog: [], result: null, createdAt: now, startedAt: null, finishedAt: null,
      },
      [{ id: host.id, nickname: host.nickname, connected: true, disconnectedAt: null, board: new PlayerBoard() }],
    );
  }

  static fromSnapshot(s: RoomSnapshot): GameRoom {
    const { players, ...rest } = structuredClone(s);
    return new GameRoom(rest, players.map((p) => ({ ...p, board: PlayerBoard.fromJSON(p.board) })));
  }

  snapshot(): RoomSnapshot {
    return structuredClone({ ...this.d, players: this.players.map((p) => ({ id: p.id, nickname: p.nickname, connected: p.connected, disconnectedAt: p.disconnectedAt, board: p.board.toJSON() })) });
  }

  // ---- leitura ----
  get code() { return this.d.code; }
  get matchId() { return this.d.matchId; }
  get phase() { return this.d.phase; }
  get hostId() { return this.d.hostId; }
  get round() { return this.d.round; }
  get roundEndsAt() { return this.d.roundEndsAt; }
  get settings() { return this.d.settings; }
  get commitment() { return this.d.commitment; }
  get seedHex() { return this.d.seedHex; }
  get result() { return this.d.result; }
  get timeline(): Timeline | null { return this.d.timeline ?? null; }
  get presentation(): unknown { return this.d.presentation ?? null; }
  get isEmpty() { return this.players.length === 0; }
  get playerList(): ReadonlyArray<Readonly<PlayerRuntime>> { return this.players; }
  isMember(id: string) { return this.players.some((p) => p.id === id); }
  boardOf(id: string): PlayerBoard { return this.requireMember(id).board; }
  characterIdsInPlay(): string[] { return this.players.flatMap((p) => Object.values(p.board.snapshot()).filter((x): x is string => !!x)); }

  // ---- lobby ----
  join(id: string, nickname: string, now: number): void {
    const existing = this.players.find((p) => p.id === id);
    if (existing) { this.markConnection(id, true, now); return; }
    this.requirePhase('lobby');
    if (this.players.length >= this.d.settings.maxPlayers) throw new DomainError('ROOM_FULL');
    this.players.push({ id, nickname, connected: true, disconnectedAt: null, board: new PlayerBoard() });
  }

  markConnection(id: string, connected: boolean, now: number): void {
    const p = this.requireMember(id);
    if (connected) { p.connected = true; p.disconnectedAt = null; }
    else if (p.connected) { p.connected = false; p.disconnectedAt = now; }
  }

  leave(id: string, now: number): void {
    this.requireMember(id);
    if (this.d.phase === 'playing') { this.markConnection(id, false, now); return; } // continua no jogo, em modo automático
    this.players = this.players.filter((p) => p.id !== id);
    if (this.d.hostId === id && this.players.length) this.d.hostId = this.players[0].id;
  }

  kick(hostId: string, targetId: string): void {
    this.requireHost(hostId); this.requirePhase('lobby');
    if (hostId === targetId) throw new DomainError('CANNOT_KICK_SELF');
    this.requireMember(targetId);
    this.players = this.players.filter((p) => p.id !== targetId);
  }

  assertHost(id: string): void { this.requireHost(id); }

  updateSettings(hostId: string, settings: RoomSettings): void {
    this.requireHost(hostId); this.requirePhase('lobby');
    validateSettings(settings);
    if (settings.maxPlayers < this.players.length) throw new DomainError('INVALID_SETTINGS');
    this.d.settings = settings;
  }

  // ---- partida ----
  start(hostId: string, pool: PoolEntry[], weights: RarityWeights, now: number, timing: RoundTiming = NO_TIMING, presentation: unknown = null): void {
    this.requireHost(hostId); this.requirePhase('lobby');
    if (this.players.length < MIN_PLAYERS) throw new DomainError('NOT_ENOUGH_PLAYERS');
    const eligible = pool.filter((e) => weights[e.rarity] > 0).length;
    if (eligible < this.players.length * TOTAL_ROUNDS) throw new DomainError('POOL_TOO_SMALL');
    const seed = generateSeed();
    this.d.seedHex = seed.toString('hex');
    this.d.commitment = commitSeed(seed, this.d.matchId);
    this.d.pool = pool.map((e) => ({ id: e.id, rarity: e.rarity }));
    this.d.weights = { ...weights };
    this.d.timing = { ...timing, highlightRarities: [...timing.highlightRarities] };
    this.d.presentation = presentation;
    this.d.phase = 'playing';
    this.d.startedAt = now;
    this.d.round = 1;
    this.dealRound(now);
  }

  /** Depois do resultado, o anfitrião leva todos de volta ao lobby da mesma sala para jogar de novo. */
  backToLobby(hostId: string): void {
    this.requireHost(hostId); this.requirePhase('finished');
    if (!this.d.result) throw new DomainError('WRONG_PHASE');
    Object.assign(this.d, {
      matchId: randomBytes(8).toString('hex'), phase: 'lobby', round: 0, roundEndsAt: null, seedHex: null, commitment: null,
      pool: null, weights: null, drawCounter: 0, drawLog: [], choiceLog: [], result: null, startedAt: null, finishedAt: null,
      timing: null, timeline: null, presentation: null,
    });
    for (const p of this.players) p.board = new PlayerBoard();
  }

  place(playerId: string, requestId: string, drawId: string, attribute: string, now: number): { duplicate: boolean } {
    this.requirePhase('playing');
    const p = this.requireMember(playerId);
    const opensAt = this.d.timeline?.opensAt ?? 0;
    if (now < opensAt) throw new DomainError('ROUND_NOT_OPEN');
    const res = p.board.place(requestId, drawId, attribute);
    if (res.duplicate) return { duplicate: true };
    this.d.choiceLog.push({ round: this.d.round, playerId, attribute: res.attribute, characterId: res.characterId, auto: false, at: now });
    this.advance(now);
    return { duplicate: false };
  }

  /** Coloca automaticamente (atributo livre sorteado pela semente) quem estourou o tempo ou está offline além da tolerância. */
  resolveTimeouts(now: number, graceMs: number): number {
    let resolved = 0;
    while (this.d.phase === 'playing') {
      const due = this.players.filter((p) => p.board.activeDraw && this.isOverdue(p, now, graceMs));
      if (!due.length) break;
      const seed = Buffer.from(this.d.seedHex!, 'hex');
      for (const p of due) {
        const free = p.board.freeSlots();
        const attr = free[rngFor(seed, `auto:${this.d.round}:${p.id}`).nextInt(free.length)];
        const res = p.board.place(`auto-${this.d.round}`, p.board.activeDraw!.drawId, attr);
        this.d.choiceLog.push({ round: this.d.round, playerId: p.id, attribute: res.attribute, characterId: res.characterId, auto: true, at: now });
        resolved++;
      }
      this.advance(now);
    }
    return resolved;
  }

  nextWakeAt(graceMs: number): number | null {
    if (this.d.phase !== 'playing') return null;
    const times: number[] = [];
    for (const p of this.players) {
      if (!p.board.activeDraw) continue;
      if (this.d.roundEndsAt !== null) times.push(this.d.roundEndsAt);
      if (!p.connected && p.disconnectedAt !== null) times.push(Math.max(p.disconnectedAt + graceMs, this.d.timeline?.opensAt ?? 0));
    }
    return times.length ? Math.min(...times) : null;
  }

  /** Revela e calcula. Só vale com a partida encerrada. */
  finalize(revealed: ReadonlyMap<string, Revealed>, thresholds: readonly RankThreshold[], now: number): void {
    if (this.d.phase !== 'finished' || this.d.result) throw new DomainError('WRONG_PHASE');
    const entries = this.players.map((p) => {
      const board = p.board.snapshot();
      const slots = {} as StoredPlayerResult['slots'];
      const attributes = {} as AttributeValues;
      for (const attr of ATTRIBUTES) {
        const cid = board[attr];
        const r = cid ? revealed.get(cid) : undefined;
        if (!cid || !r) throw new DomainError('REVEAL_FAILED');
        attributes[attr] = r.attributes[attr];
        slots[attr] = { characterId: cid, value: r.attributes[attr], version: r.version };
      }
      return { playerId: p.id, attributes, slots };
    });
    const res = computeMatchResult(entries.map(({ playerId, attributes }) => ({ playerId, attributes })), thresholds);
    this.d.result = {
      winnerIds: res.winnerIds,
      isDraw: res.isDraw,
      players: res.players.map((pr) => ({
        playerId: pr.playerId, slots: entries.find((e) => e.playerId === pr.playerId)!.slots, sum: pr.sum,
        average: pr.average, rank: pr.rank, categoriesWonList: pr.categoriesWonList,
      })),
    };
    this.d.finishedAt = now;
  }

  toAuditRecord() {
    return {
      code: this.d.code, matchId: this.d.matchId, seed: this.d.seedHex, commitment: this.d.commitment,
      pool: this.d.pool, weights: this.d.weights, draws: this.d.drawLog, choices: this.d.choiceLog,
      result: this.d.result, players: this.players.map((p) => ({ id: p.id, nickname: p.nickname })),
      startedAt: this.d.startedAt, finishedAt: this.d.finishedAt,
    };
  }

  // ---- internos ----
  private dealRound(now: number): void {
    const seed = Buffer.from(this.d.seedHex!, 'hex');
    const used = new Set(this.d.drawLog.map((l) => l.characterId)); // sem repetição na partida inteira
    const rarityOf = new Map(this.d.pool!.map((e) => [e.id, e.rarity]));
    const timing = this.d.timing ?? NO_TIMING;
    let highlight = false;
    for (const p of this.players) {
      const characterId = drawCharacter(this.d.pool!, this.d.weights!, used, rngFor(seed, `draw:${this.d.drawCounter}`));
      if (!characterId) throw new DomainError('POOL_TOO_SMALL');
      used.add(characterId);
      const drawId = randomBytes(12).toString('hex');
      p.board.receiveDraw({ drawId, characterId });
      this.d.drawLog.push({ index: this.d.drawCounter, round: this.d.round, playerId: p.id, characterId, drawId });
      this.d.drawCounter++;
      if (timing.highlightRarities.includes(rarityOf.get(characterId)!)) highlight = true;
    }
    // Linha do tempo: [contagem (só 1ª rodada)] -> roleta -> [destaque de raridade alta] -> escolhas liberadas.
    const countdownEndsAt = this.d.round === 1 && timing.introMs > 0 ? now + timing.introMs : null;
    const rollStartsAt = countdownEndsAt ?? now;
    const rollEndsAt = rollStartsAt + timing.rollMs;
    const opensAt = rollEndsAt + (highlight ? timing.highlightMs : 0);
    this.d.timeline = { countdownEndsAt, rollStartsAt, rollEndsAt, opensAt };
    this.d.roundEndsAt = this.d.settings.roundSeconds ? opensAt + this.d.settings.roundSeconds * 1000 : null;
  }

  private advance(now: number): void {
    if (!this.players.every((p) => !p.board.activeDraw)) return;
    if (this.d.round < TOTAL_ROUNDS) { this.d.round++; this.dealRound(now); }
    else { this.d.phase = 'finished'; this.d.roundEndsAt = null; this.d.timeline = null; }
  }

  private isOverdue(p: PlayerRuntime, now: number, graceMs: number): boolean {
    if (now < (this.d.timeline?.opensAt ?? 0)) return false; // ninguém é jogado automaticamente durante a roleta
    if (this.d.roundEndsAt !== null && now >= this.d.roundEndsAt) return true;
    return !p.connected && p.disconnectedAt !== null && now - p.disconnectedAt >= graceMs;
  }

  private requireMember(id: string): PlayerRuntime {
    const p = this.players.find((x) => x.id === id);
    if (!p) throw new DomainError('NOT_MEMBER');
    return p;
  }
  private requireHost(id: string): void {
    this.requireMember(id);
    if (this.d.hostId !== id) throw new DomainError('NOT_HOST');
  }
  private requirePhase(phase: Phase): void {
    if (this.d.phase !== phase) throw new DomainError('WRONG_PHASE');
  }
}
