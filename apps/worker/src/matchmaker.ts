import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env';
import { newRoomCode } from './codes';

interface Waiting { uid: string; nick: string; at: number }

/**
 * Fila de partidas públicas: um único DO ("global"). Cada jogador na fila mantém um WebSocket aberto;
 * quando há gente suficiente, cria a sala (RoomDO.createMatch) e avisa { t: 'queue:matched', d: { code } }.
 * Sair da fila = fechar o socket (ou mandar 'queue:leave').
 */
export class MatchmakerDO extends DurableObject<Env> {
  private chain: Promise<unknown> = Promise.resolve();

  async fetch(req: Request): Promise<Response> {
    const uid = req.headers.get('X-User-Id')!;
    const nick = req.headers.get('X-User-Nick')!;
    for (const old of this.ctx.getWebSockets(uid)) { try { old.close(1000, 'replaced'); } catch { /* já fechado */ } } // uma entrada por jogador
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [uid]);
    server.serializeAttachment({ uid, nick, at: Date.now() } satisfies Waiting);
    this.ctx.waitUntil(this.tryMatch());
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    let msg: { id?: unknown; t?: unknown } = {};
    try { msg = typeof message === 'string' && message.length < 512 ? JSON.parse(message) : {}; } catch { /* inválida */ }
    const id = typeof msg.id === 'string' ? msg.id.slice(0, 64) : null;
    if (msg.t === 'ping') ws.send(JSON.stringify({ id, ok: true, serverNow: Date.now() }));
    else if (msg.t === 'queue:leave') { ws.send(JSON.stringify({ id, ok: true })); ws.close(1000, 'left'); }
    else ws.send(JSON.stringify({ id, ok: false, error: 'UNKNOWN_EVENT' }));
  }

  async webSocketClose(ws: WebSocket): Promise<void> { try { ws.close(1000); } catch { /* já fechado */ } }

  /** Forma salas enquanto houver jogadores suficientes. Uma execução por vez. */
  private tryMatch(): Promise<void> {
    const run = this.chain.then(() => this.matchLoop());
    this.chain = run.catch((e) => console.error(JSON.stringify({ event: 'matchmaking.failed', message: (e as Error).message })));
    return run;
  }

  private async matchLoop(): Promise<void> {
    const size = Number(this.env.MATCHMAKING_SIZE ?? 2);
    const roundSeconds = Number(this.env.MATCHMAKING_ROUND_SECONDS ?? 30) || null;
    for (;;) {
      const queue = this.ctx.getWebSockets()
        .filter((s) => s.readyState === WebSocket.OPEN)
        .map((s) => ({ s, w: s.deserializeAttachment() as Waiting }))
        .sort((a, b) => a.w.at - b.w.at);
      if (queue.length < size) return;
      const group = queue.slice(0, size);
      let code: string | null = null;
      try {
        for (let i = 0; i < 10 && !code; i++) {
          const c = newRoomCode();
          if (await this.env.ROOMS.get(this.env.ROOMS.idFromName(c)).createMatch(c, group.map(({ w }) => ({ id: w.uid, nick: w.nick })), roundSeconds)) code = c;
        }
        if (!code) throw new Error('Não foi possível gerar código de sala');
      } catch (e) {
        // Em RPC entre DOs só a mensagem do erro atravessa; DomainError usa o código como mensagem.
        const m = (e as Error).message ?? '';
        const error = /^[A-Z_]+$/.test(m) ? m : 'INTERNAL_ERROR';
        for (const { s } of group) { s.send(JSON.stringify({ t: 'queue:error', d: { error } })); s.close(1011, error); }
        throw e;
      }
      for (const { s } of group) { s.send(JSON.stringify({ t: 'queue:matched', d: { code } })); s.close(1000, 'matched'); }
    }
  }
}
