import { randomBytes } from 'node:crypto';
import type { Redis } from 'ioredis';
import { RoomSnapshot } from '../../domain/match/game-room';
import { GameStore, QueueEntry } from './game.store';

const ROOM_TTL_S = 24 * 60 * 60;
const LOCK_TTL_MS = 10_000;
const LOCK_WAIT_MS = 5_000;
const RELEASE_LUA = `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class RedisGameStore implements GameStore {
  constructor(private readonly redis: Redis) {}

  async load(code: string) { const raw = await this.redis.get(`room:${code}`); return raw ? (JSON.parse(raw) as RoomSnapshot) : null; }
  async save(s: RoomSnapshot) { await this.redis.set(`room:${s.code}`, JSON.stringify(s), 'EX', ROOM_TTL_S); }
  async delete(code: string) { await this.redis.del(`room:${code}`); }

  /** Lock distribuído (SET NX PX + token + liberação atômica via Lua). */
  async withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const lockKey = `lock:${key}`;
    const token = randomBytes(16).toString('hex');
    const deadline = Date.now() + LOCK_WAIT_MS;
    while ((await this.redis.set(lockKey, token, 'PX', LOCK_TTL_MS, 'NX')) !== 'OK') {
      if (Date.now() > deadline) throw new Error('LOCK_TIMEOUT');
      await sleep(10 + Math.floor(Math.random() * 20));
    }
    try { return await fn(); }
    finally { await this.redis.eval(RELEASE_LUA, 1, lockKey, token).catch(() => undefined); }
  }

  async getActiveRoom(id: string) { return this.redis.get(`active:${id}`); }
  async setActiveRoom(id: string, code: string | null) {
    if (code) await this.redis.set(`active:${id}`, code, 'EX', ROOM_TTL_S); else await this.redis.del(`active:${id}`);
  }

  async enqueue(e: QueueEntry) {
    if ((await this.redis.sadd('mm:members', e.id)) !== 1) return false;
    await this.redis.hset('mm:nicks', e.id, e.nick);
    await this.redis.rpush('mm:queue', e.id);
    return true;
  }
  async removeFromQueue(id: string) {
    const removed = await this.redis.srem('mm:members', id);
    if (removed) { await this.redis.lrem('mm:queue', 0, id); await this.redis.hdel('mm:nicks', id); }
    return removed === 1;
  }
  async queueLength() { return this.redis.llen('mm:queue'); }
  async dequeue(n: number): Promise<QueueEntry[]> {
    const ids: string[] = [];
    for (let i = 0; i < n; i++) { const id = await this.redis.lpop('mm:queue'); if (!id) break; ids.push(id); }
    const out: QueueEntry[] = [];
    for (const id of ids) {
      const nick = (await this.redis.hget('mm:nicks', id)) ?? 'Jogador';
      await this.redis.srem('mm:members', id); await this.redis.hdel('mm:nicks', id);
      out.push({ id, nick });
    }
    return out;
  }
}
