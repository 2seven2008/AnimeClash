/** Segundos restantes usando o relógio do servidor (offset = serverNow - clientNow no recebimento). */
export function remainingSeconds(roundEndsAt: number | null, offset: number, now = Date.now()): number | null {
  if (roundEndsAt === null) return null;
  return Math.max(0, Math.ceil((roundEndsAt - (now + offset)) / 1000));
}
export const fmtClock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
