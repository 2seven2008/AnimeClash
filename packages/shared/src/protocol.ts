import { z } from 'zod';

/**
 * Protocolo WebSocket nativo (substitui o Socket.IO). Mesmos nomes de evento de antes.
 *
 * Cliente -> servidor: { id, t, d? }   `id` identifica o pedido; a resposta (ack) volta com o mesmo id.
 * Servidor -> cliente: { id, ok: true, ...dados } | { id, ok: false, error }   (ack)
 *                      { t: 'room:state', d: RoomView } | { t: 'room:closed', d }  (evento espontâneo)
 *
 * Identidade NUNCA vem no payload: vem da sessão autenticada na conexão.
 */

/** Tamanho máximo de uma mensagem do cliente (bytes). Mensagens maiores fecham a conexão. */
export const MAX_CLIENT_MESSAGE_BYTES = 4096;

const settings = z.object({
  maxPlayers: z.number().int().min(2).max(8),
  roundSeconds: z.number().int().min(5).max(300).nullable().optional(),
}).strict();

/** Payload de cada evento do cliente. `null` = sem payload. */
export const CLIENT_EVENTS = {
  'room:leave': null,
  'room:resync': null,
  'room:start': null,
  'room:close': null,
  'room:rematch': null, // depois do resultado: anfitrião volta todos ao lobby
  'room:settings': settings,
  'room:kick': z.object({ playerId: z.string().min(1).max(64) }).strict(),
  'game:place': z.object({
    requestId: z.string().min(8).max(64),
    drawId: z.string().min(8).max(64),
    attribute: z.string().max(32), // o domínio rejeita atributo inexistente com INVALID_ATTRIBUTE
  }).strict(),
  'ping': null, // medição de RTT: responde na hora, sem tocar no estado
} as const;

export type ClientEvent = keyof typeof CLIENT_EVENTS;
export type ClientPayload<E extends ClientEvent> = (typeof CLIENT_EVENTS)[E] extends z.ZodType<infer T> ? T : undefined;

/** Mesma regra usada para criar sala por HTTP. */
export const RoomSettingsSchema = settings;
export const RoomCodeSchema = z.string().regex(/^[A-Za-z0-9]{4,12}$/);

const envelope = z.object({
  id: z.string().min(1).max(64),
  t: z.string().max(32),
  d: z.unknown().optional(),
}).strict();

export type ParsedClientMessage =
  | { ok: true; id: string; event: ClientEvent; payload: unknown }
  | { ok: false; id: string | null; error: 'INVALID_PAYLOAD' | 'UNKNOWN_EVENT' };

/** Valida envelope + payload de uma mensagem crua do cliente. Nunca lança. */
export function parseClientMessage(raw: unknown): ParsedClientMessage {
  let data: unknown;
  try { data = typeof raw === 'string' ? JSON.parse(raw) : null; } catch { return { ok: false, id: null, error: 'INVALID_PAYLOAD' }; }
  const env = envelope.safeParse(data);
  if (!env.success) return { ok: false, id: null, error: 'INVALID_PAYLOAD' };
  const { id, t, d } = env.data;
  if (!Object.prototype.hasOwnProperty.call(CLIENT_EVENTS, t)) return { ok: false, id, error: 'UNKNOWN_EVENT' };
  const schema = CLIENT_EVENTS[t as ClientEvent];
  if (schema === null) return d === undefined || d === null ? { ok: true, id, event: t as ClientEvent, payload: undefined } : { ok: false, id, error: 'INVALID_PAYLOAD' };
  const p = schema.safeParse(d);
  return p.success ? { ok: true, id, event: t as ClientEvent, payload: p.data } : { ok: false, id, error: 'INVALID_PAYLOAD' };
}
