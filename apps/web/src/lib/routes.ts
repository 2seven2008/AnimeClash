/** Link da sala. Rota estática (/room?code=XXXX) porque o site é exportado como arquivos estáticos. */
export const roomPath = (code: string) => `/room?code=${encodeURIComponent(code)}`;
