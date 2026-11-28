import { AttributeValues } from '@anime-rank/shared';
import { computeMatchResult, rankFor } from '../src/domain/scoring/scoring';

const attrs = (f: number, v: number, r: number, i: number, h: number): AttributeValues => ({ forca: f, velocidade: v, resistencia: r, inteligencia: i, habilidade: h });

describe('rankFor', () => {
  it.each([
    [0, 'E'], [19.99, 'E'], [20, 'D'], [39.99, 'D'], [40, 'C'], [49.99, 'C'], [50, 'B'], [64.99, 'B'],
    [65, 'A'], [79.99, 'A'], [80, 'S'], [89.99, 'S'], [90, 'SS'], [100, 'SS'],
  ])('média %p => %s', (avg, rank) => expect(rankFor(avg as number)).toBe(rank));

  it('aceita faixas customizadas e rejeita inválidas', () => {
    expect(rankFor(50, [{ rank: 'S', min: 50 }, { rank: 'E', min: 0 }])).toBe('S');
    expect(() => rankFor(10, [{ rank: 'S', min: 50 }])).toThrow();
    expect(() => rankFor(10, [{ rank: 'E', min: 0 }, { rank: 'S', min: 50 }])).toThrow();
  });
});

describe('computeMatchResult', () => {
  it('reproduz o exemplo da especificação', () => {
    const res = computeMatchResult([
      { playerId: 'A', attributes: attrs(92, 88, 90, 85, 98) },
      { playerId: 'B', attributes: attrs(85, 95, 80, 92, 90) },
    ]);
    expect(res.winnerIds).toEqual(['A']);
    expect(res.isDraw).toBe(false);
    const a = res.players.find((p) => p.playerId === 'A')!, b = res.players.find((p) => p.playerId === 'B')!;
    expect(a.average).toBe(90.6); expect(a.rank).toBe('SS'); expect(a.categoriesWon).toBe(3);
    expect(b.average).toBe(88.4); expect(b.rank).toBe('S'); expect(b.categoriesWon).toBe(2);
  });
  it('desempata pela quantidade de categorias vencidas', () => {
    // somas iguais (300); A vence 3 categorias, B vence 2
    const res = computeMatchResult([
      { playerId: 'A', attributes: attrs(100, 100, 100, 0, 0) },
      { playerId: 'B', attributes: attrs(0, 0, 0, 100, 100) },
    ]);
    expect(res.winnerIds).toEqual(['A']);
  });
  it('declara empate geral quando média e categorias empatam', () => {
    const res = computeMatchResult([
      { playerId: 'A', attributes: attrs(50, 50, 50, 50, 50) },
      { playerId: 'B', attributes: attrs(50, 50, 50, 50, 50) },
    ]);
    expect(res.isDraw).toBe(true); expect(res.winnerIds.sort()).toEqual(['A', 'B']);
  });
  it('empate no topo de uma categoria não pontua para ninguém', () => {
    const res = computeMatchResult([
      { playerId: 'A', attributes: attrs(90, 10, 10, 10, 10) },
      { playerId: 'B', attributes: attrs(90, 20, 10, 10, 10) },
    ]);
    expect(res.players.find((p) => p.playerId === 'A')!.categoriesWon).toBe(0);
    expect(res.players.find((p) => p.playerId === 'B')!.categoriesWon).toBe(1);
  });
  it('suporta 3+ jogadores', () => {
    const res = computeMatchResult([
      { playerId: 'A', attributes: attrs(10, 10, 10, 10, 10) },
      { playerId: 'B', attributes: attrs(90, 90, 90, 90, 90) },
      { playerId: 'C', attributes: attrs(50, 50, 50, 50, 50) },
    ]);
    expect(res.players.map((p) => p.playerId)).toEqual(['B', 'C', 'A']);
  });
  it('rejeita valores fora de 0–100 ou não inteiros', () => {
    expect(() => computeMatchResult([{ playerId: 'A', attributes: attrs(101, 0, 0, 0, 0) }])).toThrow();
    expect(() => computeMatchResult([{ playerId: 'A', attributes: attrs(-1, 0, 0, 0, 0) }])).toThrow();
    expect(() => computeMatchResult([{ playerId: 'A', attributes: attrs(1.5, 0, 0, 0, 0) }])).toThrow();
  });
});
