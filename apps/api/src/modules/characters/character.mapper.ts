import { PublicCharacter } from '@anime-rank/shared';
import { Character } from './character.schema';

/**
 * ÚNICA projeção de personagem permitida para clientes de jogo.
 * Construída campo a campo (allowlist) — nunca por spread do documento.
 */
export function toPublicCharacter(
  c: Pick<Character, 'name' | 'anime' | 'rarity' | 'imageUrl'>,
  drawId: string,
): PublicCharacter {
  return { drawId, name: c.name, anime: c.anime, rarity: c.rarity, imageUrl: c.imageUrl ?? null };
}
