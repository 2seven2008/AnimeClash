import { applyD1Migrations, env } from 'cloudflare:test';
import { beforeEach } from 'vitest';

await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);

// O plugin não isola o D1 entre testes do mesmo arquivo: cada teste começa com as tabelas vazias.
beforeEach(async () => {
  await env.DB.batch(['match_players', 'match_audits', 'active_rooms', 'game_config', 'characters', 'sessions', 'users', 'login_failures'].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
});
