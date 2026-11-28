import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { SeededRng } from './seeded-rng';

/** Semente de 256 bits vinda do CSPRNG do sistema operacional. */
export function generateSeed(): Buffer {
  return randomBytes(32);
}

/** Compromisso publicado ANTES da partida: SHA-256("anime-rank:v1" | matchId | seed). */
export function commitSeed(seed: Buffer, matchId: string): string {
  return createHash('sha256')
    .update('anime-rank:v1')
    .update(Buffer.from([0]))
    .update(matchId, 'utf8')
    .update(Buffer.from([0]))
    .update(seed)
    .digest('hex');
}

/** Verificação pública após a revelação da semente. */
export function verifyCommitment(commitmentHex: string, seedHex: string, matchId: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(seedHex) || !/^[0-9a-f]{64}$/i.test(commitmentHex)) return false;
  const expected = Buffer.from(commitSeed(Buffer.from(seedHex, 'hex'), matchId), 'hex');
  const given = Buffer.from(commitmentHex, 'hex');
  return timingSafeEqual(expected, given);
}

export function rngFromSeed(seed: Buffer): SeededRng {
  return new SeededRng(seed);
}

/**
 * Sub-semente determinística por rótulo (ex.: "draw:7"). Torna cada sorteio independente
 * do estado do RNG, o que permite recarregar a partida do Redis e ainda reproduzir tudo.
 */
export function rngFor(seed: Buffer, label: string): SeededRng {
  return new SeededRng(createHmac('sha256', seed).update(label, 'utf8').digest());
}
