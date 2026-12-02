import { ATTRIBUTES, AttributeValues, Rarity } from '@anime-rank/shared';
import { DEFAULT_RANK_THRESHOLDS, DEFAULT_RARITY_WEIGHTS } from '../src/domain/defaults';
import { PoolEntry } from '../src/domain/draw/weighted-draw';
import { verifyCommitment } from '../src/domain/draw/commit-reveal';
import { DomainError } from '../src/domain/errors';
import { GameRoom, RoomSettings, TOTAL_ROUNDS } from '../src/domain/match/game-room';

const code = (fn: () => unknown) => { try { fn(); } catch (e) { return (e as DomainError).code; } return null; };
const pool = (n: number): PoolEntry[] => Array.from({ length: n }, (_, i) => ({ id: `c${String(i).padStart(3, '0')}`, rarity: (['comum', 'incomum', 'raro'] as Rarity[])[i % 3] }));
const SETTINGS: RoomSettings = { maxPlayers: 4, roundSeconds: null };
const T0 = 1_000_000;

function lobby(settings = SETTINGS) {
  const r = GameRoom.create('ABC123', { id: 'host', nickname: 'Host' }, settings, 'private', T0);
  r.join('p2', 'Dois', T0);
  return r;
}
function started(settings = SETTINGS, n = 60) {
  const r = lobby(settings); r.start('host', pool(n), DEFAULT_RARITY_WEIGHTS, T0); return r;
}
const placeFirstFree = (r: GameRoom, pid: string, now = T0, tag = 'x') => {
  const b = r.boardOf(pid);
  return r.place(pid, `${tag}-${r.round}-${pid}`, b.activeDraw!.drawId, b.freeSlots()[0], now);
};

describe('GameRoom — lobby', () => {
  it('valida configurações', () => {
    expect(code(() => GameRoom.create('X', { id: 'h', nickname: 'h' }, { maxPlayers: 1, roundSeconds: null }, 'private', 0))).toBe('INVALID_SETTINGS');
    expect(code(() => GameRoom.create('X', { id: 'h', nickname: 'h' }, { maxPlayers: 9, roundSeconds: null }, 'private', 0))).toBe('INVALID_SETTINGS');
    expect(code(() => GameRoom.create('X', { id: 'h', nickname: 'h' }, { maxPlayers: 4, roundSeconds: 1 }, 'private', 0))).toBe('INVALID_SETTINGS');
  });
  it('respeita lotação e fase', () => {
    const r = GameRoom.create('X', { id: 'h', nickname: 'h' }, { maxPlayers: 2, roundSeconds: null }, 'private', 0);
    r.join('a', 'a', 0);
    expect(code(() => r.join('b', 'b', 0))).toBe('ROOM_FULL');
  });
  it('só o anfitrião inicia/expulsa; não expulsa a si mesmo', () => {
    const r = lobby();
    expect(code(() => r.start('p2', pool(60), DEFAULT_RARITY_WEIGHTS, T0))).toBe('NOT_HOST');
    expect(code(() => r.kick('p2', 'host'))).toBe('NOT_HOST');
    expect(code(() => r.kick('host', 'host'))).toBe('CANNOT_KICK_SELF');
    r.kick('host', 'p2');
    expect(r.isMember('p2')).toBe(false);
  });
  it('exige jogadores mínimos e pool suficiente', () => {
    const solo = GameRoom.create('X', { id: 'h', nickname: 'h' }, SETTINGS, 'private', 0);
    expect(code(() => solo.start('h', pool(60), DEFAULT_RARITY_WEIGHTS, 0))).toBe('NOT_ENOUGH_PLAYERS');
    expect(code(() => lobby().start('host', pool(9), DEFAULT_RARITY_WEIGHTS, 0))).toBe('POOL_TOO_SMALL');
    expect(code(() => lobby().start('host', pool(60), { ...DEFAULT_RARITY_WEIGHTS, comum: 0, incomum: 0, raro: 0 }, 0))).toBe('POOL_TOO_SMALL');
  });
  it('anfitrião sai => próximo vira anfitrião; sala vazia é detectada', () => {
    const r = lobby(); r.leave('host', T0);
    expect(r.hostId).toBe('p2'); r.leave('p2', T0); expect(r.isEmpty).toBe(true);
  });
  it('não aceita novos jogadores após o início, mas permite reconexão de membro', () => {
    const r = started();
    expect(code(() => r.join('novo', 'n', T0))).toBe('WRONG_PHASE');
    r.markConnection('p2', false, T0); r.join('p2', 'Dois', T0 + 5);
    expect(r.playerList.find((p) => p.id === 'p2')!.connected).toBe(true);
  });
});

describe('GameRoom — partida', () => {
  it('publica compromisso verificável e mantém a semente fora do snapshot público (só server)', () => {
    const r = started();
    expect(r.commitment).toMatch(/^[0-9a-f]{64}$/);
    expect(verifyCommitment(r.commitment!, r.seedHex!, r.matchId)).toBe(true);
  });
  it('sorteia personagens distintos entre todos os jogadores e rodadas', () => {
    const r = started(); const seen = new Set<string>();
    for (let round = 1; round <= TOTAL_ROUNDS; round++) {
      expect(r.round).toBe(round);
      for (const p of r.playerList) { const id = p.board.activeDraw!.characterId; expect(seen.has(id)).toBe(false); seen.add(id); }
      for (const p of r.playerList) placeFirstFree(r, p.id);
    }
    expect(seen.size).toBe(TOTAL_ROUNDS * 2);
    expect(r.phase).toBe('finished');
  });
  it('rodada só avança quando todos escolheram', () => {
    const r = started();
    placeFirstFree(r, 'host');
    expect(r.round).toBe(1);
    placeFirstFree(r, 'p2');
    expect(r.round).toBe(2);
  });
  it('é reproduzível: mesma semente + pool => mesmos sorteios (verificação pós-partida)', () => {
    const r = started(); const snap = r.snapshot();
    const { rngFor } = jest.requireActual('../src/domain/draw/commit-reveal');
    const { drawCharacter } = jest.requireActual('../src/domain/draw/weighted-draw');
    const used = new Set<string>();
    for (const entry of snap.drawLog) {
      const id = drawCharacter(snap.pool!, snap.weights!, used, rngFor(Buffer.from(snap.seedHex!, 'hex'), `draw:${entry.index}`));
      expect(id).toBe(entry.characterId); used.add(id);
    }
  });
  it('sobrevive a snapshot/restauração (Redis) no meio da partida', () => {
    const r = started(); placeFirstFree(r, 'host');
    const restored = GameRoom.fromSnapshot(JSON.parse(JSON.stringify(r.snapshot())));
    expect(restored.snapshot()).toEqual(r.snapshot());
    placeFirstFree(restored, 'p2');
    expect(restored.round).toBe(2);
    expect(code(() => placeFirstFree(restored, 'host'))).toBeNull(); // rodada 2 continua jogável
  });
  it('rejeita jogador de fora e escolhas fora de fase', () => {
    const r = started();
    expect(code(() => r.place('intruso', 'r1', 'd', 'forca', T0))).toBe('NOT_MEMBER');
    expect(code(() => lobby().place('host', 'r1', 'd', 'forca', T0))).toBe('WRONG_PHASE');
  });
  it('mantém um resultado final consistente com atributos revelados', () => {
    const r = started();
    while (r.phase === 'playing') for (const p of r.playerList) placeFirstFree(r, p.id);
    const revealed = new Map(r.characterIdsInPlay().map((id, i) => [id, { attributes: Object.fromEntries(ATTRIBUTES.map((a, j) => [a, (i * 7 + j * 3) % 101])) as AttributeValues, version: 1 }]));
    r.finalize(revealed, DEFAULT_RANK_THRESHOLDS, T0 + 99);
    expect(r.result!.players).toHaveLength(2);
    expect(code(() => r.finalize(revealed, DEFAULT_RANK_THRESHOLDS, T0))).toBe('WRONG_PHASE');
    const missing = started(); while (missing.phase === 'playing') for (const p of missing.playerList) placeFirstFree(missing, p.id);
    expect(code(() => missing.finalize(new Map(), DEFAULT_RANK_THRESHOLDS, T0))).toBe('REVEAL_FAILED');
  });
  it('anfitrião volta todos ao lobby depois do resultado e a sala pode jogar de novo', () => {
    const r = started();
    expect(code(() => r.backToLobby('host'))).toBe('WRONG_PHASE'); // ainda jogando
    while (r.phase === 'playing') for (const p of r.playerList) placeFirstFree(r, p.id);
    const revealed = new Map(r.characterIdsInPlay().map((id) => [id, { attributes: Object.fromEntries(ATTRIBUTES.map((a) => [a, 50])) as AttributeValues, version: 1 }]));
    r.finalize(revealed, DEFAULT_RANK_THRESHOLDS, T0 + 99);
    const oldMatch = r.matchId;
    expect(code(() => r.backToLobby('p2'))).toBe('NOT_HOST');
    r.backToLobby('host');
    expect(r.phase).toBe('lobby');
    expect(r.result).toBeNull();
    expect(r.matchId).not.toBe(oldMatch);
    expect(r.playerList.map((p) => p.id)).toEqual(['host', 'p2']);
    expect(r.boardOf('host').freeSlots()).toHaveLength(TOTAL_ROUNDS);
    r.start('host', pool(60), DEFAULT_RARITY_WEIGHTS, T0 + 200);
    expect(r.phase).toBe('playing');
  });
});

describe('GameRoom — tempo e desconexão', () => {
  it('estouro do tempo coloca automaticamente (determinístico) e avança', () => {
    const r = started({ maxPlayers: 4, roundSeconds: 10 });
    placeFirstFree(r, 'host');
    expect(r.nextWakeAt(30_000)).toBe(T0 + 10_000);
    expect(r.resolveTimeouts(T0 + 9_999, 30_000)).toBe(0);
    expect(r.resolveTimeouts(T0 + 10_000, 30_000)).toBe(1);
    expect(r.round).toBe(2);
    expect(r.roundEndsAt).toBe(T0 + 20_000);
    expect(r.snapshot().choiceLog.filter((c) => c.auto)).toHaveLength(1);
  });
  it('jogador offline além da tolerância é jogado em modo automático até o fim', () => {
    const r = started(); r.markConnection('p2', false, T0);
    expect(r.nextWakeAt(30_000)).toBe(T0 + 30_000);
    placeFirstFree(r, 'host', T0 + 1);
    expect(r.round).toBe(1); // ainda aguardando p2
    expect(r.resolveTimeouts(T0 + 30_000, 30_000)).toBeGreaterThan(0);
    expect(r.round).toBe(2);
    // nas rodadas seguintes p2 continua offline e já passou da tolerância
    placeFirstFree(r, 'host', T0 + 30_001);
    r.resolveTimeouts(T0 + 30_001, 30_000);
    expect(r.round).toBe(3);
  });
  it('reconectar a tempo cancela o modo automático', () => {
    const r = started(); r.markConnection('p2', false, T0); r.markConnection('p2', true, T0 + 10_000);
    expect(r.resolveTimeouts(T0 + 60_000, 30_000)).toBe(0);
    expect(r.nextWakeAt(30_000)).toBeNull();
  });
  it('sair no meio do jogo vira desconexão (não remove o jogador)', () => {
    const r = started(); r.leave('p2', T0);
    expect(r.isMember('p2')).toBe(true);
    expect(r.playerList.find((p) => p.id === 'p2')!.connected).toBe(false);
  });
});
