import { env, SELF } from 'cloudflare:test';
import { ATTRIBUTES, RARITIES, RoomView } from '@anime-rank/shared';

export const BASE = 'http://example.com';

/** Entra como convidado pela rota real e devolve o token da sessão (tirado do Set-Cookie). */
export async function tokenFor(nickname: string): Promise<string> {
  const res = await SELF.fetch(`${BASE}/api/auth/guest`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname }) });
  if (res.status !== 201) throw new Error(`login falhou: ${res.status}`);
  return /ac_session=([^;]+)/.exec(res.headers.get('Set-Cookie') ?? '')![1];
}

export async function idOf(nickname: string): Promise<string> {
  return (await env.DB.prepare('SELECT id FROM users WHERE nickname = ?').bind(nickname).first<{ id: string }>())!.id;
}

/** N personagens aprovados com atributos distintos e conhecidos. */
export async function seedCharacters(n = 20, rarity?: (typeof RARITIES)[number]) {
  const now = Date.now();
  await env.DB.batch(Array.from({ length: n }, (_, i) => env.DB.prepare(
    `INSERT INTO characters (id, name, anime, rarity, status, ${ATTRIBUTES.join(', ')}, created_at, updated_at) VALUES (?, ?, ?, ?, 'approved', ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(`c${i}`, `Personagem ${i}`, `Obra ${i % 3}`, rarity ?? RARITIES[i % 4], ...ATTRIBUTES.map((_, j) => (i * 13 + j * 17 + 5) % 101), now, now)));
}

/** Sem contagem/roleta/container: escolhas liberadas na hora (para testar regras sem esperar animação). */
export async function fastConfig() {
  const effects = { countdownSeconds: 0, rouletteEnabled: false, containerEnabled: false };
  await env.DB.prepare("INSERT INTO game_config (key, value) VALUES ('default', ?)").bind(JSON.stringify({ effects })).run();
}

export async function createRoom(token: string, settings = { maxPlayers: 4, roundSeconds: null as number | null }) {
  const res = await SELF.fetch(`${BASE}/api/rooms`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(settings) });
  return { status: res.status, body: (await res.json()) as { code?: string; error?: string } };
}

type Msg = { id?: string; ok?: boolean; error?: string; t?: string; d?: unknown; [k: string]: unknown };

/** Cliente WebSocket de teste: guarda tudo que recebe e responde acks por id. */
export class Client {
  raw: string[] = [];
  state: RoomView | null = null;
  closed: { code: number; reason: string } | null = null;
  private seq = 0;
  private pending = new Map<string, (m: Msg) => void>();

  private constructor(readonly ws: WebSocket) {
    ws.addEventListener('message', (e) => {
      const text = String(e.data);
      this.raw.push(text);
      const m = JSON.parse(text) as Msg;
      if (m.id && this.pending.has(m.id)) { this.pending.get(m.id)!(m); this.pending.delete(m.id); }
      if (m.t === 'room:state') this.state = m.d as RoomView;
    });
    ws.addEventListener('close', (e) => { this.closed = { code: e.code, reason: e.reason }; });
  }

  static async connect(path: string, token: string | null, extraHeaders: Record<string, string> = {}): Promise<Client> {
    const headers: Record<string, string> = { Upgrade: 'websocket', ...extraHeaders };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await SELF.fetch(`${BASE}${path}`, { headers });
    if (!res.webSocket) throw new Error(`sem upgrade: HTTP ${res.status}`);
    res.webSocket.accept();
    return new Client(res.webSocket);
  }

  send(t: string, d?: unknown): Promise<Msg> {
    const id = `m${++this.seq}`;
    return this.sendRaw(JSON.stringify(d === undefined ? { id, t } : { id, t, d }), id);
  }

  sendRaw(text: string, id: string): Promise<Msg> {
    return new Promise((resolve) => { this.pending.set(id, resolve); this.ws.send(text); });
  }

  async waitFor(pred: (c: Client) => boolean, ms = 3000): Promise<void> {
    const t0 = Date.now();
    while (!pred(this)) {
      if (Date.now() - t0 > ms) throw new Error('timeout esperando condição');
      await new Promise((r) => setTimeout(r, 10));
    }
  }

  close() { try { this.ws.close(1000); } catch { /* já fechado */ } }
}

/** Coloca o personagem da rodada no primeiro atributo livre. */
export const placeFirstFree = (c: Client, requestId = crypto.randomUUID()) =>
  c.send('game:place', { requestId, drawId: c.state!.me.draw!.drawId, attribute: c.state!.me.freeSlots[0] });
