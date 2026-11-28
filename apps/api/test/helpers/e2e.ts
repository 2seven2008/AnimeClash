import { AddressInfo } from 'node:net';
import { INestApplication } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ATTRIBUTES, AttributeValues, Rarity, RoomView } from '@anime-rank/shared';
import { io, Socket } from 'socket.io-client';
import { DEFAULT_RANK_THRESHOLDS, DEFAULT_RARITY_WEIGHTS } from '../../src/domain/defaults';
import { AuditService } from '../../src/modules/audit/audit.service';
import { CharactersService } from '../../src/modules/characters/characters.service';
import { GameConfigService } from '../../src/modules/config/game-config.service';
import { GameGateway } from '../../src/modules/game/game.gateway';
import { GAME_OPTIONS, GameService } from '../../src/modules/game/game.service';
import { GAME_STORE, InMemoryGameStore } from '../../src/modules/game/game.store';
import { MatchmakingService } from '../../src/modules/game/matchmaking.service';

export const SECRET = 'x'.repeat(40);
const RARITIES: Rarity[] = ['comum', 'incomum', 'raro', 'epico'];

/** "Banco" falso com valores distintos por personagem. */
export const FAKE_DB = new Map(
  Array.from({ length: 60 }, (_, i) => {
    const attributes = Object.fromEntries(ATTRIBUTES.map((a, j) => [a, (i * 13 + j * 17 + 5) % 101])) as AttributeValues;
    return [`c${String(i).padStart(3, '0')}`, { id: `c${String(i).padStart(3, '0')}`, name: `Personagem ${i}`, anime: `Obra ${i % 5}`, rarity: RARITIES[i % 4], imageUrl: null, attributes, version: 1 }];
  }),
);

const fakeCharacters = {
  getApprovedPool: async () => [...FAKE_DB.values()].map((c) => ({ id: c.id, rarity: c.rarity })),
  getPublicFieldsMany: async (ids: string[]) => new Map(ids.filter((i) => FAKE_DB.has(i)).map((i) => { const c = FAKE_DB.get(i)!; return [i, { name: c.name, anime: c.anime, rarity: c.rarity, imageUrl: c.imageUrl }]; })),
  revealAttributes: async (ids: string[]) => new Map(ids.map((i) => [i, { attributes: FAKE_DB.get(i)!.attributes, version: 1 }])),
};
const fakeConfig = { get: async () => ({ rarityWeights: DEFAULT_RARITY_WEIGHTS, rankThresholds: DEFAULT_RANK_THRESHOLDS }) };

export interface Harness { app: INestApplication; port: number; token: (id: string, nick?: string) => string; client: (id: string, opts?: { token?: string; autoplay?: boolean }) => Promise<TestClient>; audit: jest.Mock; close: () => Promise<void> }

export async function startHarness(graceMs = 150): Promise<Harness> {
  const audit = jest.fn();
  const mod = await Test.createTestingModule({
    imports: [JwtModule.register({ secret: SECRET, signOptions: { expiresIn: '1h' } })],
    providers: [
      GameService, MatchmakingService, GameGateway,
      { provide: GAME_STORE, useValue: new InMemoryGameStore() },
      { provide: GAME_OPTIONS, useValue: { graceMs, matchmakingSize: 2, matchmakingRoundSeconds: null } },
      { provide: CharactersService, useValue: fakeCharacters },
      { provide: GameConfigService, useValue: fakeConfig },
      { provide: AuditService, useValue: { record: audit } },
    ],
  }).compile();
  const app = mod.createNestApplication();
  await app.listen(0);
  const port = (app.getHttpServer().address() as AddressInfo).port;
  const jwt = app.get(JwtService);
  const clients: TestClient[] = [];
  const token = (id: string, nick = id) => jwt.sign({ sub: id, role: 'player', nick });
  return {
    app, port, token, audit,
    client: async (id, opts = {}) => { const c = new TestClient(port, opts.token ?? token(id), id); clients.push(c); await c.ready(); if (opts.autoplay) c.autoplay = true; return c; },
    close: async () => { clients.forEach((c) => c.socket.close()); await app.close(); },
  };
}

let reqCounter = 0;
export const reqId = () => `req-${Date.now()}-${reqCounter++}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class TestClient {
  socket: Socket;
  states: RoomView[] = [];
  raw: string[] = [];
  acks: string[] = [];
  closed: { code: string | null; reason: string }[] = [];
  exceptions: unknown[] = [];
  autoplay = false;

  constructor(port: number, token: string, readonly id: string) {
    this.socket = io(`http://localhost:${port}`, { auth: { token }, transports: ['websocket'], reconnection: false, forceNew: true });
    this.socket.onAny((ev, ...args) => this.raw.push(JSON.stringify({ ev, args })));
    this.socket.on('room:state', (v: RoomView) => {
      this.states.push(v);
      if (this.autoplay && v.phase === 'playing' && v.me.draw) void this.place(v.me.draw.drawId, v.me.freeSlots[0]);
    });
    this.socket.on('room:closed', (e) => this.closed.push(e));
    this.socket.on('exception', (e) => this.exceptions.push(e));
  }
  ready() { return new Promise<void>((res, rej) => { this.socket.once('connect', () => res()); this.socket.once('connect_error', rej); }); }
  get last(): RoomView | undefined { return this.states[this.states.length - 1]; }
  emit<T = { ok: boolean; error?: string }>(ev: string, payload?: unknown): Promise<T> {
    return new Promise((res) => this.socket.emit(ev, payload, (a: T) => { this.acks.push(JSON.stringify(a)); res(a); }));
  }
  place(drawId: string, attribute: string, requestId = reqId()) { return this.emit('game:place', { requestId, drawId, attribute }); }
  async waitFor(pred: (v: RoomView) => boolean, ms = 8000): Promise<RoomView> {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { const v = [...this.states].reverse().find(pred); if (v) return v; await sleep(10); }
    throw new Error(`timeout esperando estado (${this.id}); último=${JSON.stringify(this.last?.phase)} r${this.last?.round}`);
  }
}

/** Cria sala com host + convidados e inicia. */
export async function startedRoom(h: Harness, ids: string[], settings = { maxPlayers: 4, roundSeconds: null as number | null }) {
  const clients = await Promise.all(ids.map((id) => h.client(id)));
  const { code } = (await clients[0].emit<{ ok: true; code: string }>('room:create', settings)) as { code: string };
  for (const c of clients.slice(1)) await c.emit('room:join', { code });
  const res = await clients[0].emit('room:start');
  await Promise.all(clients.map((c) => c.waitFor((v) => v.phase === 'playing' && !!v.me.draw)));
  return { clients, code, res };
}
export const sleepMs = sleep;
