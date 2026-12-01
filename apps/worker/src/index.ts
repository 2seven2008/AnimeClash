import { RoomCodeSchema, RoomSettingsSchema } from '@anime-rank/shared';
import { handleApi, json } from './api';
import { authenticate, User } from './auth';
import { newRoomCode } from './codes';
import { getActiveRoom, setActiveRoom } from './d1';
import type { Env } from './env';

export { RoomDO } from './room';
export { MatchmakerDO } from './matchmaker';

/**
 * Rotas:
 *   GET  /api/health
 *   POST /api/rooms              { maxPlayers, roundSeconds }  -> { code }
 *   GET  /api/me/active-room     -> { code | null }   (retomar partida após recarregar)
 *   GET  /ws/room/:code          WebSocket da sala (entra ou reconecta)
 *   GET  /ws/queue               WebSocket da fila de partidas públicas
 *
 *   /api/auth/*, /api/me, /api/public/*, /api/admin/*  (ver api.ts)
 */

/** Recusa um WebSocket com motivo legível pelo cliente (o navegador não lê corpo de upgrade recusado). */
function rejectWs(reason: string): Response {
  const [client, server] = Object.values(new WebSocketPair());
  server.accept();
  server.send(JSON.stringify({ t: 'room:closed', d: { code: null, reason } }));
  server.close(4000, reason);
  return new Response(null, { status: 101, webSocket: client });
}

/** Sem Origin (fora do navegador), mesma origem do Worker (site servido por ele) ou uma de WEB_ORIGIN (dev). */
const originAllowed = (env: Env, req: Request, origin = req.headers.get('Origin')) =>
  origin === null || origin === new URL(req.url).origin || (env.WEB_ORIGIN ?? '').split(',').map((o) => o.trim()).includes(origin);

/** Encaminha ao DO com a identidade já verificada. `set` sobrescreve qualquer X-User-* vindo do cliente. */
function withUser(req: Request, u: User): Request {
  const h = new Headers(req.headers);
  h.set('X-User-Id', u.id);
  h.set('X-User-Nick', u.nick);
  return new Request(req, { headers: h });
}

/** Sala ativa real do jogador (limpa associação velha de sala que já não o tem como membro). */
async function activeRoomOf(env: Env, uid: string): Promise<string | null> {
  const code = await getActiveRoom(env.DB, uid);
  if (!code) return null;
  if (await env.ROOMS.get(env.ROOMS.idFromName(code)).isMember(uid)) return code;
  await setActiveRoom(env.DB, uid, null);
  return null;
}

/**
 * CORS só para desenvolvimento (site em :3000, Worker em :8787). Em produção site e API têm a mesma origem
 * e nada disso entra em jogo. Só origens de WEB_ORIGIN, com cookie (credentials).
 */
function corsHeaders(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  };
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const origin = req.headers.get('Origin');
    const cors = !!origin && origin !== new URL(req.url).origin && originAllowed(env, req) && new URL(req.url).pathname.startsWith('/api/');
    if (req.method === 'OPTIONS') return cors ? new Response(null, { status: 204, headers: corsHeaders(origin!) }) : json({ error: 'FORBIDDEN_ORIGIN' }, 403);
    const res = await route(req, env);
    if (!cors) return res;
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(corsHeaders(origin!))) out.headers.set(k, v);
    return out;
  },
} satisfies ExportedHandler<Env>;

async function route(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;

    if (path === '/api/health') return json({ ok: true });

    // CSRF: além do cookie SameSite=Strict, escrita vinda de outra origem é recusada.
    if (req.method !== 'GET' && req.method !== 'HEAD' && !originAllowed(env, req)) return json({ error: 'FORBIDDEN_ORIGIN' }, 403);

    if (path.startsWith('/ws/')) {
      if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'UPGRADE_REQUIRED' }, 426);
      if (!originAllowed(env, req)) return json({ error: 'FORBIDDEN_ORIGIN' }, 403);
      const user = await authenticate(req, env.DB);
      if (!user) return rejectWs('UNAUTHORIZED');

      const roomMatch = /^\/ws\/room\/([^/]+)$/.exec(path);
      if (roomMatch) {
        const parsed = RoomCodeSchema.safeParse(roomMatch[1]);
        if (!parsed.success) return rejectWs('ROOM_NOT_FOUND');
        const code = parsed.data.toUpperCase();
        const active = await activeRoomOf(env, user.id);
        if (active && active !== code) return rejectWs('ALREADY_IN_ROOM');
        return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(withUser(req, user));
      }
      if (path === '/ws/queue') {
        const active = await activeRoomOf(env, user.id); // como antes: entrar na fila tira da sala atual
        if (active) await env.ROOMS.get(env.ROOMS.idFromName(active)).leaveUser(user.id);
        return env.MATCHMAKER.get(env.MATCHMAKER.idFromName('global')).fetch(withUser(req, user));
      }
      return json({ error: 'NOT_FOUND' }, 404);
    }

    if (path === '/api/rooms' && req.method === 'POST') {
      const user = await authenticate(req, env.DB);
      if (!user) return json({ error: 'UNAUTHORIZED' }, 401);
      const body = RoomSettingsSchema.safeParse(await req.json().catch(() => null));
      if (!body.success) return json({ error: 'INVALID_PAYLOAD' }, 400);
      if (await activeRoomOf(env, user.id)) return json({ error: 'ALREADY_IN_ROOM' }, 409);
      const settings = { maxPlayers: body.data.maxPlayers, roundSeconds: body.data.roundSeconds ?? null };
      for (let i = 0; i < 10; i++) {
        const code = newRoomCode();
        if (await env.ROOMS.get(env.ROOMS.idFromName(code)).create(code, { id: user.id, nick: user.nick }, settings, 'private')) return json({ code }, 201);
      }
      return json({ error: 'INTERNAL_ERROR' }, 500);
    }

    if (path === '/api/me/active-room' && req.method === 'GET') {
      const user = await authenticate(req, env.DB);
      if (!user) return json({ error: 'UNAUTHORIZED' }, 401);
      return json({ code: await activeRoomOf(env, user.id) });
    }

    if (path.startsWith('/api/')) {
      const res = await handleApi(req, env, path, await authenticate(req, env.DB));
      if (res) return res;
    }
    // Links antigos /room/CODIGO (de antes da exportação estática) -> /room?code=CODIGO
    const old = /^\/room\/([A-Za-z0-9]{4,12})\/?$/.exec(path);
    if (old) return Response.redirect(new URL(`/room?code=${old[1].toUpperCase()}`, req.url).toString(), 301);
    if (path.startsWith('/api/') || path.startsWith('/ws/')) return json({ error: 'NOT_FOUND' }, 404);
    return env.ASSETS.fetch(req);
}
