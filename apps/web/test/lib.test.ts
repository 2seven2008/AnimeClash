import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { errorMessage } from '../src/lib/labels';
import { fmtClock, remainingSeconds } from '../src/lib/time';
import { verifyCommitment } from '../src/lib/verify';

const commit = (seed: Buffer, matchId: string) =>
  createHash('sha256').update('anime-rank:v1').update(Buffer.from([0])).update(matchId, 'utf8').update(Buffer.from([0])).update(seed).digest('hex');

describe('verifyCommitment (navegador) é compatível com o servidor', () => {
  const seed = Buffer.alloc(32, 9), id = 'abcd1234abcd1234';
  it('aceita o par correto', async () => expect(await verifyCommitment(commit(seed, id), seed.toString('hex'), id)).toBe(true));
  it('rejeita semente, matchId ou formato errados', async () => {
    expect(await verifyCommitment(commit(seed, id), Buffer.alloc(32, 8).toString('hex'), id)).toBe(false);
    expect(await verifyCommitment(commit(seed, id), seed.toString('hex'), 'outro')).toBe(false);
    expect(await verifyCommitment('x', 'y', id)).toBe(false);
  });
});

describe('tempo', () => {
  it('usa o relógio do servidor e não fica negativo', () => {
    expect(remainingSeconds(null, 0)).toBeNull();
    expect(remainingSeconds(10_000, 0, 4_001)).toBe(6);
    expect(remainingSeconds(10_000, 3_000, 4_000)).toBe(3); // relógio local atrasado 3s
    expect(remainingSeconds(10_000, 0, 99_999)).toBe(0);
  });
  it('formata mm:ss', () => { expect(fmtClock(5)).toBe('0:05'); expect(fmtClock(125)).toBe('2:05'); });
});

describe('mensagens de erro', () => {
  it('traduz códigos conhecidos e tem fallback', () => {
    expect(errorMessage('ROOM_FULL')).toMatch(/cheia/);
    expect(errorMessage('???')).toMatch(/Algo deu errado/);
  });
});
