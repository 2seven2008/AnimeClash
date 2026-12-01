import { DEFAULT_EFFECTS, Rarity } from '@anime-rank/shared';
import { DEFAULT_RARITY_WEIGHTS } from '../src/domain/defaults';
import { PoolEntry } from '../src/domain/draw/weighted-draw';
import { DomainError } from '../src/domain/errors';
import { GameRoom, RoundTiming } from '../src/domain/match/game-room';
import { timingFrom, validateEffects } from '../src/modules/config/game-config.service';

const T0 = 1_000_000;
const code = (fn: () => unknown) => { try { fn(); } catch (e) { return (e as DomainError).code; } return null; };
const pool = (n: number, rarity: Rarity = 'comum'): PoolEntry[] => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, rarity }));
const TIMING: RoundTiming = { introMs: 5000, rollMs: 3000, highlightMs: 2000, highlightRarities: ['lendario', 'mitico', 'secreto'] };

function started(p: PoolEntry[], roundSeconds: number | null = 30) {
  const r = GameRoom.create('ABC123', { id: 'h', nickname: 'H' }, { maxPlayers: 2, roundSeconds }, 'private', T0);
  r.join('p2', 'P2', T0);
  r.start('h', p, DEFAULT_RARITY_WEIGHTS, T0, TIMING, { any: 'presentation' });
  return r;
}
const place = (r: GameRoom, pid: string, now: number) => {
  const b = r.boardOf(pid);
  return r.place(pid, `req-${r.round}-${pid}`, b.activeDraw!.drawId, b.freeSlots()[0], now);
};

describe('Linha do tempo da rodada (contagem + roleta)', () => {
  it('1ª rodada: contagem, depois roleta; escolhas só após abrir', () => {
    const r = started(pool(20));
    expect(r.timeline).toEqual({ countdownEndsAt: T0 + 5000, rollStartsAt: T0 + 5000, rollEndsAt: T0 + 8000, opensAt: T0 + 8000 });
    expect(r.roundEndsAt).toBe(T0 + 8000 + 30_000); // o tempo de escolha começa a contar só depois da roleta
    expect(code(() => place(r, 'h', T0 + 7999))).toBe('ROUND_NOT_OPEN');
    expect(code(() => place(r, 'h', T0 + 8000))).toBeNull();
  });

  it('rodadas seguintes não repetem a contagem', () => {
    const r = started(pool(20));
    place(r, 'h', T0 + 9000); place(r, 'p2', T0 + 9000);
    expect(r.round).toBe(2);
    expect(r.timeline).toEqual({ countdownEndsAt: null, rollStartsAt: T0 + 9000, rollEndsAt: T0 + 12_000, opensAt: T0 + 12_000 });
  });

  it('raridade alta acrescenta o tempo do efeito de container', () => {
    const r = started(pool(20, 'lendario'));
    expect(r.timeline!.opensAt).toBe(T0 + 5000 + 3000 + 2000);
  });

  it('jogador desconectado não é jogado automaticamente durante a roleta', () => {
    const r = started(pool(20), null);
    r.markConnection('p2', false, T0);
    expect(r.resolveTimeouts(T0 + 7000, 100)).toBe(0);
    expect(r.nextWakeAt(100)).toBe(T0 + 8000);
    expect(r.resolveTimeouts(T0 + 8000, 100)).toBe(1);
  });

  it('snapshot preserva linha do tempo e apresentação', () => {
    const r = GameRoom.fromSnapshot(started(pool(20)).snapshot());
    expect(r.timeline!.opensAt).toBe(T0 + 8000);
    expect(r.presentation).toEqual({ any: 'presentation' });
  });
});

describe('Configuração de efeitos', () => {
  it('converte efeitos em tempos impostos pelo servidor', () => {
    expect(timingFrom(DEFAULT_EFFECTS)).toEqual({ introMs: 5000, rollMs: 3000, highlightMs: 2200, highlightRarities: ['lendario', 'mitico', 'secreto'] });
    expect(timingFrom({ ...DEFAULT_EFFECTS, rouletteEnabled: false, containerEnabled: false, countdownSeconds: 0 })).toEqual({ introMs: 0, rollMs: 0, highlightMs: 0, highlightRarities: [] });
  });
  it('rejeita valores fora dos limites, tipos errados e chaves desconhecidas', () => {
    expect(code(() => validateEffects(DEFAULT_EFFECTS, { countdownSeconds: 60 }))).toBe('INVALID_CONFIG');
    expect(code(() => validateEffects(DEFAULT_EFFECTS, { rouletteMs: 1.5 }))).toBe('INVALID_CONFIG');
    expect(code(() => validateEffects(DEFAULT_EFFECTS, { particles: 'sim' }))).toBe('INVALID_CONFIG');
    expect(code(() => validateEffects(DEFAULT_EFFECTS, { rarityEffects: { ultra: 'glow' } }))).toBe('INVALID_CONFIG');
    expect(code(() => validateEffects(DEFAULT_EFFECTS, { rarityEffects: { comum: 'explosao' } }))).toBe('INVALID_CONFIG');
    expect(code(() => validateEffects(DEFAULT_EFFECTS, { hack: 1 }))).toBe('INVALID_CONFIG');
    const next = validateEffects(DEFAULT_EFFECTS, { countdownSeconds: 3, rarityEffects: { comum: 'container' }, containerMinRarity: 'epico' });
    expect(next).toMatchObject({ countdownSeconds: 3 });
    expect(next.rarityEffects).toEqual({ ...DEFAULT_EFFECTS.rarityEffects, comum: 'container' }); // só muda o que veio; chave antiga ignorada
    expect(timingFrom(next).highlightRarities).toEqual(['comum', 'lendario', 'mitico', 'secreto']);
  });
});
