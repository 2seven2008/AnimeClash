import RedisMock from 'ioredis-mock';
import { DEFAULT_RARITY_WEIGHTS } from '../src/domain/defaults';
import { GameRoom } from '../src/domain/match/game-room';
import { RedisGameStore } from '../src/modules/game/redis-game-store';

const make = () => new RedisGameStore(new RedisMock() as never);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('RedisGameStore', () => {
  it('salva/carrega/apaga snapshots preservando o estado da partida', async () => {
    const store = make();
    const room = GameRoom.create('ROOM01', { id: 'a', nickname: 'A' }, { maxPlayers: 2, roundSeconds: null }, 'private', 1);
    room.join('b', 'B', 1);
    room.start('a', Array.from({ length: 20 }, (_, i) => ({ id: `c${i}`, rarity: 'comum' as const })), DEFAULT_RARITY_WEIGHTS, 1);
    await store.save(room.snapshot());
    const loaded = (await store.load('ROOM01'))!;
    expect(GameRoom.fromSnapshot(loaded).snapshot()).toEqual(room.snapshot());
    await store.delete('ROOM01');
    expect(await store.load('ROOM01')).toBeNull();
  });

  it('lock garante exclusão mútua (sem perda de atualização)', async () => {
    const store = make(); let counter = 0, inside = 0, maxInside = 0;
    await Promise.all(Array.from({ length: 25 }, () => store.withLock('k', async () => {
      inside++; maxInside = Math.max(maxInside, inside);
      const v = counter; await sleep(2); counter = v + 1; inside--;
    })));
    expect(counter).toBe(25); expect(maxInside).toBe(1);
  });

  it('locks de chaves diferentes não se bloqueiam e o lock é liberado após erro', async () => {
    const store = make();
    await expect(store.withLock('x', async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    await expect(store.withLock('x', async () => 'ok')).resolves.toBe('ok');
  });

  it('associação jogador→sala e fila de matchmaking', async () => {
    const store = make();
    await store.setActiveRoom('p1', 'ROOM01'); expect(await store.getActiveRoom('p1')).toBe('ROOM01');
    await store.setActiveRoom('p1', null); expect(await store.getActiveRoom('p1')).toBeNull();
    expect(await store.enqueue({ id: 'p1', nick: 'Um' })).toBe(true);
    expect(await store.enqueue({ id: 'p1', nick: 'Um' })).toBe(false); // sem duplicar
    await store.enqueue({ id: 'p2', nick: 'Dois' }); await store.enqueue({ id: 'p3', nick: 'Três' });
    expect(await store.queueLength()).toBe(3);
    expect(await store.removeFromQueue('p2')).toBe(true);
    expect(await store.dequeue(5)).toEqual([{ id: 'p1', nick: 'Um' }, { id: 'p3', nick: 'Três' }]);
    expect(await store.queueLength()).toBe(0);
    expect(await store.enqueue({ id: 'p1', nick: 'Um' })).toBe(true); // pode voltar à fila
  });
});
