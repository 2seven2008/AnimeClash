import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => ({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        // Segredo só de teste; em produção vem de `wrangler secret put ADMIN_TOKEN`.
        bindings: { TEST_MIGRATIONS: await readD1Migrations('./migrations'), ADMIN_TOKEN: 'token-de-admin-de-teste-'.padEnd(48, 'x'), DISCONNECT_GRACE_SECONDS: '1', WEB_ORIGIN: 'http://localhost:3000,http://127.0.0.1:3000' },
      },
    }),
  ],
  test: { setupFiles: ['./test/setup.ts'] },
}));
