import { RoomSnapshot } from '../../domain/match/game-room';

export const GAME_STORE = Symbol('GAME_STORE');

export interface QueueEntry { id: string; nick: string }

/** Persistência temporária do estado das partidas, presença e matchmaking (Redis em produção). */
export interface GameStore {
  load(code: string): Promise<RoomSnapshot | null>;
  save(snapshot: RoomSnapshot): Promise<void>;
  delete(code: string): Promise<void>;
  /** Exclusão mútua por chave (sala/matchmaking). Serializa operações concorrentes. */
  withLock<T>(key: string, fn: () => Promise<T>): Promise<T>;
  getActiveRoom(playerId: string): Promise<string | null>;
  setActiveRoom(playerId: string, code: string | null): Promise<void>;
  enqueue(entry: QueueEntry): Promise<boolean>;
  removeFromQueue(playerId: string): Promise<boolean>;
  queueLength(): Promise<number>;
  dequeue(n: number): Promise<QueueEntry[]>;
}

export class InMemoryGameStore implements GameStore {
  private rooms = new Map<string, string>();
  private active = new Map<string, string>();
  private queue: QueueEntry[] = [];
  private locks = new Map<string, Promise<void>>();

  async load(code: string) { const raw = this.rooms.get(code); return raw ? (JSON.parse(raw) as RoomSnapshot) : null; }
  async save(s: RoomSnapshot) { this.rooms.set(s.code, JSON.stringify(s)); }
  async delete(code: string) { this.rooms.delete(code); }

  async withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const mine = new Promise<void>((r) => (release = r));
    const tail = prev.then(() => mine);
    this.locks.set(key, tail);
    await prev;
    try { return await fn(); }
    finally { release(); if (this.locks.get(key) === tail) this.locks.delete(key); }
  }

  async getActiveRoom(id: string) { return this.active.get(id) ?? null; }
  async setActiveRoom(id: string, code: string | null) { code ? this.active.set(id, code) : this.active.delete(id); }
  async enqueue(e: QueueEntry) { if (this.queue.some((q) => q.id === e.id)) return false; this.queue.push(e); return true; }
  async removeFromQueue(id: string) { const n = this.queue.length; this.queue = this.queue.filter((q) => q.id !== id); return this.queue.length < n; }
  async queueLength() { return this.queue.length; }
  async dequeue(n: number) { return this.queue.splice(0, n); }
}
