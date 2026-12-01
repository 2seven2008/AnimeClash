const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 símbolos, sem 0/O/1/I

/** Código de sala de 6 caracteres com CSPRNG. 256 % 32 = 0, então o módulo não tem viés. */
export function newRoomCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => ALPHABET[b % 32]).join('');
}
