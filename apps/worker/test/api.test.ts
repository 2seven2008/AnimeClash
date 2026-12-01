import { env, SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { BASE, tokenFor } from './helpers';

const ADMIN = { username: 'dono', password: 'senha-de-teste-123' }; // mesmo valor do vitest.config.ts

function call(path: string, init: { method?: string; token?: string; cookie?: string; body?: unknown; origin?: string } = {}) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  if (init.cookie) headers.Cookie = init.cookie;
  if (init.origin) headers.Origin = init.origin;
  return SELF.fetch(`${BASE}${path}`, { method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
}

async function adminToken() {
  const res = await call('/api/auth/admin', { method: 'POST', body: ADMIN });
  expect(res.status).toBe(200);
  return /ac_session=([^;]+)/.exec(res.headers.get('Set-Cookie')!)![1];
}

const char = (over: Record<string, unknown> = {}) => ({
  name: 'Teste', anime: 'Obra', rarity: 'raro', attributes: { forca: 10, velocidade: 20, resistencia: 30, inteligencia: 40, habilidade: 50 }, ...over,
});

describe('sessão de convidado', () => {
  it('cookie HttpOnly + Secure + SameSite=Strict; o banco guarda só o hash do token', async () => {
    const res = await call('/api/auth/guest', { method: 'POST', body: { nickname: 'Gojo_Fan' } });
    expect(res.status).toBe(201);
    const cookie = res.headers.get('Set-Cookie')!;
    expect(cookie).toMatch(/HttpOnly/); expect(cookie).toMatch(/Secure/); expect(cookie).toMatch(/SameSite=Strict/);
    const token = /ac_session=([^;]+)/.exec(cookie)![1];
    const me = await call('/api/me', { cookie: `ac_session=${token}` });
    expect(await me.json()).toMatchObject({ user: { nickname: 'Gojo_Fan', role: 'player' } });
    const rows = (await env.DB.prepare('SELECT token_hash FROM sessions').all<{ token_hash: string }>()).results;
    expect(rows.length).toBe(1);
    expect(rows[0].token_hash).not.toBe(token);
  });

  it('apelido repetido ganha sufixo; "admin" é reservado; apelido inválido é recusado', async () => {
    await tokenFor('Luffy');
    const second = await (await call('/api/auth/guest', { method: 'POST', body: { nickname: 'Luffy' } })).json() as { user: { nickname: string } };
    expect(second.user.nickname).toMatch(/^Luffy-\d{3,4}$/);
    const adm = await (await call('/api/auth/guest', { method: 'POST', body: { nickname: 'Admin' } })).json() as { user: { nickname: string; role: string } };
    expect(adm.user.nickname).toMatch(/^Admin-\d+$/);
    expect(adm.user.role).toBe('player');
    expect((await call('/api/auth/guest', { method: 'POST', body: { nickname: 'a b' } })).status).toBe(400);
    expect((await call('/api/auth/guest', { method: 'POST', body: { nickname: 'ok_nick', role: 'admin' } })).status).toBe(400); // campo extra
  });

  it('logout invalida a sessão; token inventado não vale', async () => {
    const t = await tokenFor('Naruto');
    expect((await call('/api/me', { token: t })).status).toBe(200);
    expect((await call('/api/auth/logout', { method: 'POST', token: t })).status).toBe(204);
    expect((await call('/api/me', { token: t })).status).toBe(401);
    expect((await call('/api/me', { token: 'a'.repeat(64) })).status).toBe(401);
  });

  it('CSRF: escrita vinda de outra origem é recusada', async () => {
    expect((await call('/api/auth/guest', { method: 'POST', body: { nickname: 'Sasuke' }, origin: 'https://evil.example' })).status).toBe(403);
    expect((await call('/api/auth/guest', { method: 'POST', body: { nickname: 'Sasuke' }, origin: 'http://localhost:3000' })).status).toBe(201);
  });
});

describe('CORS de desenvolvimento', () => {
  it('só a origem do site recebe CORS com cookie; preflight de origem estranha é recusado', async () => {
    const pre = await SELF.fetch(`${BASE}/api/auth/guest`, { method: 'OPTIONS', headers: { Origin: 'http://localhost:3000' } });
    expect(pre.status).toBe(204);
    expect(pre.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:3000');
    expect(pre.headers.get('Access-Control-Allow-Credentials')).toBe('true');
    expect((await SELF.fetch(`${BASE}/api/auth/guest`, { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } })).status).toBe(403);
    const get = await call('/api/public/config', { origin: 'https://evil.example' });
    expect(get.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
});

describe('site servido pelo Worker (mesma origem)', () => {
  it('escrita vinda da própria origem é aceita sem configurar WEB_ORIGIN', async () => {
    expect((await call('/api/auth/guest', { method: 'POST', body: { nickname: 'MesmaOrigem' }, origin: BASE })).status).toBe(201);
  });
  it('link antigo /room/CODIGO redireciona para /room?code=CODIGO', async () => {
    const res = await SELF.fetch(`${BASE}/room/ab12cd`, { redirect: 'manual' });
    expect(res.status).toBe(301);
    expect(res.headers.get('Location')).toBe(`${BASE}/room?code=AB12CD`);
  });
});

describe('login do admin', () => {
  it('5 senhas erradas bloqueiam o IP, até a senha certa, por 15 minutos', async () => {
    for (let i = 0; i < 5; i++) expect((await call('/api/auth/admin', { method: 'POST', body: { username: 'dono', password: `errada-${i}` } })).status).toBe(401);
    const blocked = await call('/api/auth/admin', { method: 'POST', body: ADMIN });
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ error: 'TOO_MANY_ATTEMPTS' });
  });
});

describe('admin', () => {
  it('token errado não entra; jogador não acessa rotas de admin', async () => {
    expect((await call('/api/auth/admin', { method: 'POST', body: { username: 'dono', password: 'chute' } })).status).toBe(401);
    expect((await call('/api/auth/admin', { method: 'POST', body: { username: 'outro', password: ADMIN.password } })).status).toBe(401);
    expect((await call('/api/auth/admin', { method: 'POST', body: { token: ADMIN.password } })).status).toBe(400); // formato antigo
    const player = await tokenFor('Zoro');
    expect((await call('/api/admin/config', { token: player })).status).toBe(403);
    expect((await call('/api/admin/characters', { token: player })).status).toBe(403);
    expect((await call('/api/admin/config')).status).toBe(401);
  });

  it('tema: renomeia e recolore com validação; só o que foi enviado muda; a config pública mostra o tema', async () => {
    const t = await adminToken();
    const ok = await call('/api/admin/config', { method: 'PATCH', token: t, body: { theme: {
      accent: '#FF00AA',
      rarities: { lendario: { label: 'Divino', color: '#00ffcc' }, secreto: { frame: 'gradient', gradient: ['#FF0000', '#0000ff'] } },
      attributes: { forca: { label: 'Poder', hint: '', color: '#ff0000' } },
      texts: { tagline: 'Monte seu time.' },
    } } });
    expect(ok.status).toBe(200);
    const pub = await (await call('/api/public/config')).json() as { theme: { accent: string; rarities: Record<string, { label: string; color: string; frame?: string; gradient?: string[] }>; attributes: Record<string, { label: string }>; texts: { tagline: string; taglineHighlight: string } } };
    expect(pub.theme.accent).toBe('#ff00aa');
    expect(pub.theme.rarities.lendario).toMatchObject({ label: 'Divino', color: '#00ffcc', frame: 'glow' });
    expect(pub.theme.rarities.secreto).toMatchObject({ frame: 'gradient', gradient: ['#ff0000', '#0000ff'] });
    expect(pub.theme.rarities.comum.label).toBe('Comum'); // o resto continua igual
    expect(pub.theme.attributes.forca.label).toBe('Poder');
    expect(pub.theme.texts).toEqual({ tagline: 'Monte seu time.', taglineHighlight: 'Só no fim você descobre quem venceu.' });

    for (const theme of [{ accent: 'red' }, { rarities: { ultra: { label: 'X' } } }, { rarities: { comum: { label: '' } } }, { attributes: { forca: { icon: 'x' } } }, { rarities: { comum: { label: 'x'.repeat(21) } } }, { rarities: { comum: { frame: 'neon' } } }, { rarities: { comum: { gradient: ['#ffffff'] } } }, { rarities: { comum: { gradient: ['#fff', '#000'] } } }]) {
      const bad = await call('/api/admin/config', { method: 'PATCH', token: t, body: { theme } });
      expect(bad.status).toBe(400);
    }
  });

  it('efeito por raridade muda o tempo da rodada no servidor', async () => {
    const t = await adminToken();
    const res = await call('/api/admin/config', { method: 'PATCH', token: t, body: { effects: { rarityEffects: { comum: 'container', lendario: 'glow' } } } });
    expect(res.status).toBe(200);
    const fx = (await res.json() as { effects: { rarityEffects: Record<string, string> } }).effects.rarityEffects;
    expect(fx.comum).toBe('container');
    expect(fx.lendario).toBe('glow');
    expect((await call('/api/admin/config', { method: 'PATCH', token: t, body: { effects: { rarityEffects: { comum: 'explosao' } } } })).status).toBe(400);
  });

  it('configura efeitos com validação; a config pública reflete a mudança', async () => {
    const t = await adminToken();
    const bad = await call('/api/admin/config', { method: 'PATCH', token: t, body: { effects: { countdownSeconds: 99 } } });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ error: 'INVALID_CONFIG', message: expect.stringContaining('countdownSeconds') });
    const ok = await call('/api/admin/config', { method: 'PATCH', token: t, body: { effects: { countdownSeconds: 3 }, rarityWeights: { secreto: 0 } } });
    expect(ok.status).toBe(200);
    const pub = await (await call('/api/public/config')).json() as { effects: { countdownSeconds: number } };
    expect(pub.effects.countdownSeconds).toBe(3);
    expect(JSON.stringify(pub)).not.toContain('rarityWeights'); // pesos não são públicos
  });

  it('CRUD de personagens: rascunho, validação, versão ao mudar atributos, aprovação e vitrine sem segredos', async () => {
    const t = await adminToken();
    expect((await call('/api/admin/characters', { method: 'POST', token: t, body: char({ attributes: { forca: 101, velocidade: 0, resistencia: 0, inteligencia: 0, habilidade: 0 } }) })).status).toBe(400);
    expect((await call('/api/admin/characters', { method: 'POST', token: t, body: char({ imageUrl: 'http://inseguro.example/a.png' }) })).status).toBe(400);
    const created = await (await call('/api/admin/characters', { method: 'POST', token: t, body: char() })).json() as { _id: string; status: string; version: number };
    expect(created).toMatchObject({ status: 'draft', version: 1 });
    expect((await call('/api/admin/characters', { method: 'POST', token: t, body: char() })).status).toBe(409); // mesmo nome + obra

    // fora do sorteio e da vitrine enquanto não aprovado
    expect(await (await call('/api/public/characters')).json()).toEqual([]);
    await call(`/api/admin/characters/${created._id}/status`, { method: 'PATCH', token: t, body: { status: 'approved' } });
    const showcase = await (await call('/api/public/characters')).json() as Record<string, unknown>[];
    expect(showcase).toEqual([{ name: 'Teste', anime: 'Obra', rarity: 'raro', imageUrl: null }]); // sem id, sem atributos

    const edited = await (await call(`/api/admin/characters/${created._id}`, { method: 'PATCH', token: t, body: { attributes: { forca: 99, velocidade: 20, resistencia: 30, inteligencia: 40, habilidade: 50 } } })).json() as { version: number; status: string };
    expect(edited).toMatchObject({ version: 2, status: 'review' }); // mudou atributo: volta para revisão
    const renamed = await (await call(`/api/admin/characters/${created._id}`, { method: 'PATCH', token: t, body: { description: 'ok' } })).json() as { version: number };
    expect(renamed.version).toBe(2); // sem mudar atributo, versão fica

    expect((await call(`/api/admin/characters/${created._id}`, { method: 'DELETE', token: t })).status).toBe(204);
    expect((await call(`/api/admin/characters/${created._id}`, { method: 'DELETE', token: t })).status).toBe(404);
  });
});
