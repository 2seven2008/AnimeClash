/**
 * Autenticação do Worker: sessões aleatórias guardadas no D1 (só o hash) e entregues em cookie HttpOnly.
 * Jogadores entram como convidado (só apelido). Admin entra com usuário e senha (segredos ADMIN_USERNAME / ADMIN_PASSWORD).
 * Ninguém usa senha: sem hash caro de senha, cabe no limite de CPU do plano grátis.
 */
export interface User { id: string; nick: string; role: 'player' | 'admin' }

export const COOKIE = 'ac_session';
export const GUEST_TTL_MS = 30 * 24 * 3600 * 1000;
export const ADMIN_TTL_MS = 12 * 3600 * 1000;
export const ADMIN_USER = { id: 'admin', nick: 'admin' } as const;
const NICK_RE = /^[\w-]{3,20}$/;

const toHex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const sha256 = async (s: string) => toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

export function tokenFrom(req: Request): string | null {
  const m = /(?:^|;\s*)ac_session=([A-Za-z0-9_-]{20,100})(?:;|$)/.exec(req.headers.get('Cookie') ?? '');
  if (m) return m[1];
  const auth = req.headers.get('Authorization'); // clientes fora do navegador (e testes)
  return auth?.startsWith('Bearer ') ? auth.slice(7) : null;
}

/** 1 consulta ao D1 por requisição HTTP ou por conexão WebSocket (nunca por jogada). */
export async function authenticate(req: Request, db: D1Database, now = Date.now()): Promise<User | null> {
  const token = tokenFrom(req);
  if (!token) return null;
  const row = await db.prepare(
    'SELECT u.id, u.nickname, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?',
  ).bind(await sha256(token), now).first<{ id: string; nickname: string; role: 'player' | 'admin' }>();
  return row ? { id: row.id, nick: row.nickname, role: row.role } : null;
}

/** Cria a sessão e devolve o cabeçalho Set-Cookie. O token em si nunca é gravado. */
export async function startSession(db: D1Database, userId: string, ttlMs: number, now = Date.now()): Promise<{ token: string; cookie: string }> {
  const token = toHex(crypto.getRandomValues(new Uint8Array(32)).buffer as ArrayBuffer);
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now), // limpeza oportunista
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), userId, now + ttlMs),
  ]);
  return { token, cookie: `${COOKIE}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${Math.floor(ttlMs / 1000)}` };
}

export async function endSession(req: Request, db: D1Database): Promise<string> {
  const token = tokenFrom(req);
  if (token) await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  return `${COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`;
}

/** Convidado: apelido livre ou, se já usado, com sufixo numérico aleatório (como no backend antigo). */
export async function createGuest(db: D1Database, nickname: string, now = Date.now()): Promise<{ id: string; nick: string } | 'INVALID_PAYLOAD' | 'USER_EXISTS'> {
  if (!NICK_RE.test(nickname)) return 'INVALID_PAYLOAD';
  const reserved = nickname.toLowerCase() === ADMIN_USER.nick; // "admin" puro é do administrador
  for (let attempt = reserved ? 1 : 0; attempt < 6; attempt++) {
    const nick = attempt === 0 ? nickname : `${nickname}-${100 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9900)}`;
    const id = crypto.randomUUID();
    try {
      await db.prepare('INSERT INTO users (id, nickname, role, guest, created_at) VALUES (?, ?, \'player\', 1, ?)').bind(id, nick, now).run();
      return { id, nick };
    } catch (e) {
      if (!String((e as Error).message).includes('UNIQUE')) throw e; // apelido ocupado: tenta com sufixo
    }
  }
  return 'USER_EXISTS';
}

const sameSecret = async (given: string, expected: string) => {
  const [a, b] = await Promise.all([given, expected].map((s) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
  return crypto.subtle.timingSafeEqual(a, b); // hash dos dois lados: compara em tempo constante mesmo com tamanhos diferentes
};

/**
 * Login do admin contra os segredos do Cloudflare (não ficam no banco, por isso não precisam de hash lento).
 * Sem segredos configurados, ou senha com menos de 12 caracteres, o login de admin fica desligado.
 */
export async function isAdminLogin(username: string, password: string, env: { ADMIN_USERNAME?: string; ADMIN_PASSWORD?: string }): Promise<boolean> {
  if (!env.ADMIN_USERNAME || !env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 12) return false;
  const [u, p] = await Promise.all([sameSecret(username, env.ADMIN_USERNAME), sameSecret(password, env.ADMIN_PASSWORD)]);
  return u && p;
}

export const MAX_LOGIN_FAILURES = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;

/** Quantas tentativas erradas este IP fez na janela atual. */
export async function recentFailures(db: D1Database, ip: string, now = Date.now()): Promise<number> {
  return (await db.prepare('SELECT COUNT(*) AS n FROM login_failures WHERE ip = ? AND at > ?').bind(ip, now - LOGIN_WINDOW_MS).first<{ n: number }>())?.n ?? 0;
}

export async function recordFailure(db: D1Database, ip: string, now = Date.now()): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM login_failures WHERE at <= ?').bind(now - LOGIN_WINDOW_MS),
    db.prepare('INSERT INTO login_failures (ip, at) VALUES (?, ?)').bind(ip, now),
  ]);
}

/** Garante a linha do usuário admin (id fixo) para a sessão poder apontar para ele. */
export async function ensureAdminUser(db: D1Database, now = Date.now()): Promise<void> {
  await db.prepare("INSERT OR IGNORE INTO users (id, nickname, role, guest, created_at) VALUES (?, ?, 'admin', 0, ?)").bind(ADMIN_USER.id, ADMIN_USER.nick, now).run();
}
