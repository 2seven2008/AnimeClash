import { z } from 'zod';
import { applyConfigPatch, ConfigPatch } from '../../api/src/domain/config';
import { DomainError } from '../../api/src/domain/errors';
import {
  ADMIN_TTL_MS, ADMIN_USER, authenticate, createGuest, endSession, ensureAdminUser, GUEST_TTL_MS, isAdminLogin, MAX_LOGIN_FAILURES, recentFailures, recordFailure, startSession, User,
} from './auth';
import { CreateCharacterSchema, createCharacter, deleteCharacter, getCharacter, listCharacters, setStatus, showcase, StatusSchema, UpdateCharacterSchema, updateCharacter } from './characters';
import { loadConfig } from './d1';
import type { Env } from './env';

/** Rotas HTTP fora do jogo em tempo real: login, sessão, vitrine e admin. */

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

const GuestSchema = z.object({ nickname: z.string().min(3).max(20) }).strict();
const AdminLoginSchema = z.object({ username: z.string().min(1).max(64), password: z.string().min(1).max(256) }).strict();
const ConfigSchema = z.object({
  rarityWeights: z.record(z.string(), z.number().int().min(0)).optional(),
  rankThresholds: z.array(z.object({ rank: z.string(), min: z.number().int().min(0).max(100) }).strict()).optional(),
  effects: z.record(z.string(), z.unknown()).optional(),
  theme: z.record(z.string(), z.unknown()).optional(), // validado campo a campo no domínio (validateTheme)
}).strict();

async function body<T>(req: Request, schema: z.ZodType<T>): Promise<T | null> {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}

/**
 * Trata a rota se for dela; senão devolve null. `user` já vem autenticado (ou null).
 * Erros de domínio viram { error: CODIGO } (e mensagem legível só para INVALID_CONFIG, útil ao admin).
 */
export async function handleApi(req: Request, env: Env, path: string, user: User | null): Promise<Response | null> {
  try {
    return await route(req, env, path, user);
  } catch (e) {
    if (e instanceof DomainError) return json({ error: e.code, ...(e.code === 'INVALID_CONFIG' ? { message: e.message } : {}) }, 400);
    throw e;
  }
}

async function route(req: Request, env: Env, path: string, user: User | null): Promise<Response | null> {
  const db = env.DB;
  const m = req.method;

  // ---- sessão ----
  if (path === '/api/auth/guest' && m === 'POST') {
    const b = await body(req, GuestSchema);
    if (!b) return json({ error: 'INVALID_PAYLOAD' }, 400);
    const guest = await createGuest(db, b.nickname);
    if (guest === 'INVALID_PAYLOAD') return json({ error: guest }, 400);
    if (guest === 'USER_EXISTS') return json({ error: guest }, 409);
    const s = await startSession(db, guest.id, GUEST_TTL_MS);
    return json({ user: { id: guest.id, nickname: guest.nick, role: 'player' } }, 201, { 'Set-Cookie': s.cookie });
  }
  if (path === '/api/auth/admin' && m === 'POST') {
    // Contra quem tenta adivinhar a senha: 5 erros em 15 min bloqueiam o IP até a janela passar.
    const ip = req.headers.get('CF-Connecting-IP') ?? 'local';
    if ((await recentFailures(db, ip)) >= MAX_LOGIN_FAILURES) return json({ error: 'TOO_MANY_ATTEMPTS' }, 429);
    const b = await body(req, AdminLoginSchema);
    if (!b) return json({ error: 'INVALID_PAYLOAD' }, 400);
    if (!(await isAdminLogin(b.username, b.password, env))) { await recordFailure(db, ip); return json({ error: 'INVALID_CREDENTIALS' }, 401); }
    await db.prepare('DELETE FROM login_failures WHERE ip = ?').bind(ip).run();
    await ensureAdminUser(db);
    const s = await startSession(db, ADMIN_USER.id, ADMIN_TTL_MS);
    return json({ user: { id: ADMIN_USER.id, nickname: ADMIN_USER.nick, role: 'admin' } }, 200, { 'Set-Cookie': s.cookie });
  }
  if (path === '/api/auth/logout' && m === 'POST') return json(null, 204, { 'Set-Cookie': await endSession(req, db) });

  // ---- públicas ----
  if (path === '/api/public/config' && m === 'GET') {
    const { effects, theme } = await loadConfig(db);
    return json({ effects, theme }, 200, { 'Cache-Control': 'public, max-age=30' });
  }
  if (path === '/api/public/characters' && m === 'GET') return json(await showcase(db), 200, { 'Cache-Control': 'public, max-age=60' });

  // ---- daqui para baixo: precisa de sessão ----
  const isOurs = /^\/api\/(me|admin)(\/|$)/.test(path);
  if (!isOurs) return null;
  if (!user) return json({ error: 'UNAUTHORIZED' }, 401);

  if (path === '/api/me' && m === 'GET') return json({ user: { id: user.id, nickname: user.nick, role: user.role } });

  // ---- admin ----
  if (path.startsWith('/api/admin/')) {
    if (user.role !== 'admin') return json({ error: 'FORBIDDEN' }, 403);
    if (path === '/api/admin/config') {
      if (m === 'GET') return json(await loadConfig(db));
      if (m === 'PATCH') {
        const b = await body(req, ConfigSchema);
        if (!b) return json({ error: 'INVALID_PAYLOAD' }, 400);
        const next = applyConfigPatch(await loadConfig(db), b as ConfigPatch);
        await db.prepare("INSERT INTO game_config (key, value) VALUES ('default', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(next)).run();
        return json(next);
      }
    }
    if (path === '/api/admin/characters') {
      if (m === 'GET') return json(await listCharacters(db, new URL(req.url).searchParams.get('status') ?? undefined));
      if (m === 'POST') {
        const b = await body(req, CreateCharacterSchema);
        if (!b) return json({ error: 'INVALID_PAYLOAD' }, 400);
        try { return json(await createCharacter(db, b), 201); }
        catch (e) { if (String((e as Error).message).includes('UNIQUE')) return json({ error: 'CHARACTER_EXISTS' }, 409); throw e; }
      }
    }
    const one = /^\/api\/admin\/characters\/([\w-]{1,64})(\/status)?$/.exec(path);
    if (one) {
      const [, id, status] = one;
      if (status && m === 'PATCH') {
        const b = await body(req, StatusSchema);
        if (!b) return json({ error: 'INVALID_PAYLOAD' }, 400);
        const c = await setStatus(db, id, b.status);
        return c ? json(c) : json({ error: 'CHARACTER_NOT_FOUND' }, 404);
      }
      if (!status && m === 'GET') { const c = await getCharacter(db, id); return c ? json(c) : json({ error: 'CHARACTER_NOT_FOUND' }, 404); }
      if (!status && m === 'PATCH') {
        const b = await body(req, UpdateCharacterSchema);
        if (!b) return json({ error: 'INVALID_PAYLOAD' }, 400);
        const c = await updateCharacter(db, id, b);
        return c ? json(c) : json({ error: 'CHARACTER_NOT_FOUND' }, 404);
      }
      if (!status && m === 'DELETE') return (await deleteCharacter(db, id)) ? json(null, 204) : json({ error: 'CHARACTER_NOT_FOUND' }, 404);
    }
  }
  return json({ error: 'NOT_FOUND' }, 404);
}
