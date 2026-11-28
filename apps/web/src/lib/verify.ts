/** Recalcula o compromisso no navegador: SHA-256("anime-rank:v1" 0x00 matchId 0x00 seed). */
export async function verifyCommitment(commitmentHex: string, seedHex: string, matchId: string): Promise<boolean> {
  if (!/^[0-9a-f]{64}$/i.test(seedHex) || !/^[0-9a-f]{64}$/i.test(commitmentHex)) return false;
  const enc = new TextEncoder();
  const seed = Uint8Array.from(seedHex.match(/../g)!.map((b) => parseInt(b, 16)));
  const parts = [enc.encode('anime-rank:v1'), Uint8Array.of(0), enc.encode(matchId), Uint8Array.of(0), seed];
  const buf = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { buf.set(p, o); o += p.length; }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  const hex = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
  return hex === commitmentHex.toLowerCase();
}
