import { createHmac } from 'node:crypto';

/**
 * RNG determinístico a partir de uma semente secreta (HMAC-SHA256 em modo contador).
 * Mesma semente + mesma sequência de chamadas => mesma sequência de saídas,
 * o que permite verificar a partida após a revelação da semente.
 */
export class SeededRng {
  private counter = 0;
  private buffer: Buffer = Buffer.alloc(0);
  private pos = 0;

  constructor(private readonly seed: Buffer) {
    if (seed.length < 32) throw new Error('Semente deve ter ao menos 32 bytes');
  }

  private refill(): void {
    const ctr = Buffer.alloc(8);
    ctr.writeBigUInt64BE(BigInt(this.counter++));
    this.buffer = createHmac('sha256', this.seed).update(ctr).digest();
    this.pos = 0;
  }

  private nextUint32(): number {
    if (this.pos + 4 > this.buffer.length) this.refill();
    const v = this.buffer.readUInt32BE(this.pos);
    this.pos += 4;
    return v;
  }

  /** Inteiro uniforme em [0, maxExclusive) sem viés (rejection sampling). */
  nextInt(maxExclusive: number): number {
    if (!Number.isInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > 0x100000000) {
      throw new RangeError('maxExclusive inválido');
    }
    const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
    let v: number;
    do {
      v = this.nextUint32();
    } while (v >= limit);
    return v % maxExclusive;
  }
}
