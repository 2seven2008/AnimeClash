import { ATTRIBUTES, Attribute, AttributeValues, RankLetter } from '@anime-rank/shared';
import { DEFAULT_RANK_THRESHOLDS, RankThreshold } from '../defaults';
import { DomainError } from '../errors';

export interface PlayerAttributes {
  playerId: string;
  attributes: AttributeValues;
}

export interface PlayerResult {
  playerId: string;
  sum: number;
  average: number; // arredondada a 2 casas, apenas para exibição
  rank: RankLetter;
  categoriesWon: number;
  categoriesWonList: Attribute[];
}

export interface MatchResult {
  players: PlayerResult[]; // ordenados por colocação
  winnerIds: string[];
  isDraw: boolean;
}

export function assertValidThresholds(t: readonly RankThreshold[]): void {
  if (t.length === 0) throw new DomainError('INVALID_CONFIG', 'Sem faixas de rank');
  const mins = t.map((x) => x.min);
  const sortedDesc = [...mins].sort((a, b) => b - a);
  if (mins.some((m, i) => m !== sortedDesc[i]) || new Set(mins).size !== mins.length) {
    throw new DomainError('INVALID_CONFIG', 'Faixas devem estar em ordem decrescente e sem repetição');
  }
  if (Math.min(...mins) !== 0) throw new DomainError('INVALID_CONFIG', 'A menor faixa deve começar em 0');
}

export function rankFor(average: number, thresholds: readonly RankThreshold[] = DEFAULT_RANK_THRESHOLDS): RankLetter {
  assertValidThresholds(thresholds);
  const hit = thresholds.find((t) => average >= t.min);
  return (hit ?? thresholds[thresholds.length - 1]).rank;
}

function assertValidAttributes(a: AttributeValues): void {
  for (const k of ATTRIBUTES) {
    const v = a[k];
    if (!Number.isInteger(v) || v < 0 || v > 100) throw new DomainError('INVALID_ATTRIBUTE_VALUES', `${k}=${v}`);
  }
}

/**
 * Cálculo final (somente servidor).
 * - Categoria: vence quem tem o maior valor ÚNICO; empate no topo = ninguém pontua.
 * - Vencedor: maior soma (equivale à maior média, sem erro de ponto flutuante);
 *   desempate por categorias vencidas; persistindo, empate geral.
 */
export function computeMatchResult(
  entries: readonly PlayerAttributes[],
  thresholds: readonly RankThreshold[] = DEFAULT_RANK_THRESHOLDS,
): MatchResult {
  if (entries.length < 1) throw new DomainError('INVALID_CONFIG', 'Sem jogadores');
  entries.forEach((e) => assertValidAttributes(e.attributes));

  const wins = new Map<string, Attribute[]>(entries.map((e) => [e.playerId, []]));
  for (const attr of ATTRIBUTES) {
    const max = Math.max(...entries.map((e) => e.attributes[attr]));
    const top = entries.filter((e) => e.attributes[attr] === max);
    if (top.length === 1) wins.get(top[0].playerId)!.push(attr);
  }

  const players: PlayerResult[] = entries.map((e) => {
    const sum = ATTRIBUTES.reduce((s, k) => s + e.attributes[k], 0);
    const exactAvg = sum / ATTRIBUTES.length;
    const won = wins.get(e.playerId)!;
    return {
      playerId: e.playerId,
      sum,
      average: Math.round(exactAvg * 100) / 100,
      rank: rankFor(exactAvg, thresholds),
      categoriesWon: won.length,
      categoriesWonList: won,
    };
  });

  players.sort((a, b) => b.sum - a.sum || b.categoriesWon - a.categoriesWon);
  const best = players[0];
  const winners = players.filter((p) => p.sum === best.sum && p.categoriesWon === best.categoriesWon);
  return { players, winnerIds: winners.map((w) => w.playerId), isDraw: winners.length > 1 };
}
