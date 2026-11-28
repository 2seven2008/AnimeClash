import { RankLetter, Rarity } from '@anime-rank/shared';

/** Pesos inteiros. Sobrescritos em runtime pela configuração do admin (GameConfig). */
export const DEFAULT_RARITY_WEIGHTS: Record<Rarity, number> = {
  comum: 4000,
  incomum: 2500,
  raro: 1800,
  epico: 1000,
  lendario: 500,
  mitico: 150,
  secreto: 50,
};

export interface RankThreshold {
  rank: RankLetter;
  min: number; // média mínima (inclusive)
}

export const DEFAULT_RANK_THRESHOLDS: RankThreshold[] = [
  { rank: 'SS', min: 90 },
  { rank: 'S', min: 80 },
  { rank: 'A', min: 65 },
  { rank: 'B', min: 50 },
  { rank: 'C', min: 40 },
  { rank: 'D', min: 20 },
  { rank: 'E', min: 0 },
];
