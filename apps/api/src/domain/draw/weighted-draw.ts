import { RARITIES, Rarity } from '@anime-rank/shared';
import { DomainError } from '../errors';
import { SeededRng } from './seeded-rng';

export interface PoolEntry {
  id: string;
  rarity: Rarity;
}
export type RarityWeights = Record<Rarity, number>;

export function assertValidWeights(weights: RarityWeights): void {
  for (const r of RARITIES) {
    const w = weights[r];
    if (!Number.isInteger(w) || w < 0) throw new DomainError('INVALID_CONFIG', `Peso inválido para ${r}`);
  }
  if (RARITIES.every((r) => weights[r] === 0)) throw new DomainError('INVALID_CONFIG', 'Todos os pesos são zero');
}

/**
 * Sorteia raridade (ponderada) e depois um personagem dentro dela.
 * Raridades sem candidatos disponíveis são ignoradas (pesos renormalizados).
 * Retorna null se não houver nenhum candidato.
 * A ordenação por id garante reprodutibilidade independente da ordem do banco.
 */
export function drawCharacter(
  pool: readonly PoolEntry[],
  weights: RarityWeights,
  excludedIds: ReadonlySet<string>,
  rng: SeededRng,
): string | null {
  assertValidWeights(weights);
  const byRarity = new Map<Rarity, string[]>();
  for (const e of [...pool].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    if (excludedIds.has(e.id)) continue;
    const list = byRarity.get(e.rarity) ?? [];
    list.push(e.id);
    byRarity.set(e.rarity, list);
  }
  const candidates = RARITIES.filter((r) => (byRarity.get(r)?.length ?? 0) > 0 && weights[r] > 0);
  if (candidates.length === 0) return null;

  const total = candidates.reduce((s, r) => s + weights[r], 0);
  let roll = rng.nextInt(total);
  for (const r of candidates) {
    roll -= weights[r];
    if (roll < 0) {
      const list = byRarity.get(r)!;
      return list[rng.nextInt(list.length)];
    }
  }
  throw new Error('Inalcançável');
}
