/**
 * Exportação estática: `next build` gera arquivos em `out/`, servidos pelo próprio Worker do Cloudflare
 * (mesma origem da API e do WebSocket). Não há servidor Node em produção.
 * @type {import('next').NextConfig}
 */
export default {
  output: "export",
  reactStrictMode: true,
  // só desenvolvimento: permite abrir um 2º jogador em http://127.0.0.1:3000 (outro cookie)
  allowedDevOrigins: ["127.0.0.1"],
};
