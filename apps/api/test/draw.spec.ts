import { Rarity } from '@anime-rank/shared';
import { commitSeed, generateSeed, rngFromSeed, verifyCommitment } from '../src/domain/draw/commit-reveal';
import { SeededRng } from '../src/domain/draw/seeded-rng';
import { drawCharacter, PoolEntry, RarityWeights } from '../src/domain/draw/weighted-draw';
import { DEFAULT_RARITY_WEIGHTS } from '../src/domain/defaults';

const FIXED = Buffer.alloc(32, 7);

describe('SeededRng', () => {
  it('é determinístico para a mesma semente', () => {
    const a = new SeededRng(FIXED), b = new SeededRng(FIXED);
    const sa = Array.from({ length: 50 }, () => a.nextInt(1000));
    const sb = Array.from({ length: 50 }, () => b.nextInt(1000));
    expect(sa).toEqual(sb);
  });
  it('sementes diferentes geram sequências diferentes', () => {
    const a = new SeededRng(FIXED), b = new SeededRng(Buffer.alloc(32, 8));
    expect(Array.from({ length: 20 }, () => a.nextInt(1e6))).not.toEqual(Array.from({ length: 20 }, () => b.nextInt(1e6)));
  });
  it('é aproximadamente uniforme (sem viés grosseiro)', () => {
    const r = new SeededRng(FIXED), counts = Array(6).fill(0);
    for (let i = 0; i < 60000; i++) counts[r.nextInt(6)]++;
    counts.forEach((c) => expect(Math.abs(c - 10000)).toBeLessThan(500));
  });
  it('rejeita semente curta e limites inválidos', () => {
    expect(() => new SeededRng(Buffer.alloc(8))).toThrow();
    expect(() => new SeededRng(FIXED).nextInt(0)).toThrow(RangeError);
    expect(() => new SeededRng(FIXED).nextInt(1.5)).toThrow(RangeError);
  });
});

describe('commit-reveal', () => {
  it('verifica semente revelada contra o compromisso', () => {
    const seed = generateSeed(), c = commitSeed(seed, 'match-1');
    expect(verifyCommitment(c, seed.toString('hex'), 'match-1')).toBe(true);
  });
  it('falha com outra semente, outro matchId ou entrada malformada', () => {
    const seed = generateSeed(), c = commitSeed(seed, 'match-1');
    expect(verifyCommitment(c, generateSeed().toString('hex'), 'match-1')).toBe(false);
    expect(verifyCommitment(c, seed.toString('hex'), 'match-2')).toBe(false);
    expect(verifyCommitment('zz', 'yy', 'match-1')).toBe(false);
  });
  it('permite reproduzir os sorteios após a revelação', () => {
    const seed = generateSeed();
    const pool: PoolEntry[] = Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, rarity: i % 2 ? 'raro' : 'comum' }));
    const run = (s: Buffer) => { const r = rngFromSeed(s); const used = new Set<string>(); return Array.from({ length: 10 }, () => { const id = drawCharacter(pool, DEFAULT_RARITY_WEIGHTS, used, r)!; used.add(id); return id; }); };
    expect(run(seed)).toEqual(run(Buffer.from(seed.toString('hex'), 'hex')));
  });
});

describe('drawCharacter', () => {
  const w = (o: Partial<RarityWeights>): RarityWeights => ({ comum: 0, incomum: 0, raro: 0, epico: 0, lendario: 0, mitico: 0, secreto: 0, ...o });

  it('respeita pesos de raridade (~75/25)', () => {
    const pool: PoolEntry[] = [{ id: 'a', rarity: 'comum' }, { id: 'b', rarity: 'raro' }];
    const r = new SeededRng(FIXED); const n: Record<string, number> = { a: 0, b: 0 };
    for (let i = 0; i < 20000; i++) n[drawCharacter(pool, w({ comum: 3000, raro: 1000 }), new Set(), r)!]++;
    expect(n.a / 20000).toBeGreaterThan(0.72); expect(n.a / 20000).toBeLessThan(0.78);
  });
  it('nunca repete personagens excluídos e esgota o pool com null', () => {
    const pool: PoolEntry[] = Array.from({ length: 8 }, (_, i) => ({ id: `c${i}`, rarity: (['comum', 'raro'] as Rarity[])[i % 2] }));
    const r = new SeededRng(FIXED), used = new Set<string>();
    for (let i = 0; i < 8; i++) { const id = drawCharacter(pool, w({ comum: 1, raro: 1 }), used, r)!; expect(used.has(id)).toBe(false); used.add(id); }
    expect(used.size).toBe(8);
    expect(drawCharacter(pool, w({ comum: 1, raro: 1 }), used, r)).toBeNull();
  });
  it('renormaliza quando a raridade sorteada não tem candidatos', () => {
    const pool: PoolEntry[] = [{ id: 'a', rarity: 'comum' }];
    expect(drawCharacter(pool, w({ comum: 1, secreto: 1000 }), new Set(), new SeededRng(FIXED))).toBe('a');
  });
  it('é independente da ordem do pool', () => {
    const pool: PoolEntry[] = Array.from({ length: 20 }, (_, i) => ({ id: `c${i}`, rarity: 'comum' as Rarity }));
    const a = drawCharacter(pool, DEFAULT_RARITY_WEIGHTS, new Set(), new SeededRng(FIXED));
    const b = drawCharacter([...pool].reverse(), DEFAULT_RARITY_WEIGHTS, new Set(), new SeededRng(FIXED));
    expect(a).toBe(b);
  });
  it('rejeita pesos inválidos', () => {
    const pool: PoolEntry[] = [{ id: 'a', rarity: 'comum' }];
    expect(() => drawCharacter(pool, w({}), new Set(), new SeededRng(FIXED))).toThrow();
    expect(() => drawCharacter(pool, w({ comum: -1 }), new Set(), new SeededRng(FIXED))).toThrow();
    expect(() => drawCharacter(pool, w({ comum: 1.5 }), new Set(), new SeededRng(FIXED))).toThrow();
  });
});
