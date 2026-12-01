import { ATTRIBUTES, AttributeValues, PlacedCharacter, Rarity } from '@anime-rank/shared';
import { EffectiveConfig, resolveConfig, StoredConfig } from '../../api/src/domain/config';
import { PoolEntry } from '../../api/src/domain/draw/weighted-draw';
import { Revealed } from '../../api/src/domain/match/game-room';

/** Acesso ao D1. Todas as consultas são parametrizadas (bind), nunca concatenam entrada do usuário. */

interface PoolRow { id: string; rarity: Rarity; name: string; anime: string; image_url: string | null }

/** Pool do sorteio + dados públicos de cada personagem, numa consulta só (lido uma vez no início da partida). */
export async function loadPool(db: D1Database): Promise<{ pool: PoolEntry[]; info: Record<string, PlacedCharacter> }> {
  const { results } = await db.prepare("SELECT id, rarity, name, anime, image_url FROM characters WHERE status = 'approved'").all<PoolRow>();
  const info: Record<string, PlacedCharacter> = {};
  for (const r of results) info[r.id] = { name: r.name, anime: r.anime, rarity: r.rarity, imageUrl: r.image_url };
  return { pool: results.map((r) => ({ id: r.id, rarity: r.rarity })), info };
}

/** Atributos secretos: só chamado pela sala depois que a partida terminou. */
export async function revealAttributes(db: D1Database, ids: string[]): Promise<Map<string, Revealed>> {
  if (!ids.length) return new Map();
  const marks = ids.map(() => '?').join(',');
  const { results } = await db.prepare(`SELECT id, version, ${ATTRIBUTES.join(', ')} FROM characters WHERE id IN (${marks})`).bind(...ids).all<Record<string, number | string>>();
  return new Map(results.map((r) => [String(r.id), {
    version: Number(r.version),
    attributes: Object.fromEntries(ATTRIBUTES.map((a) => [a, Number(r[a])])) as AttributeValues,
  }]));
}

export async function loadConfig(db: D1Database): Promise<EffectiveConfig> {
  const row = await db.prepare("SELECT value FROM game_config WHERE key = 'default'").first<{ value: string }>();
  let stored: StoredConfig | null = null;
  try { stored = row ? JSON.parse(row.value) : null; } catch { /* valor corrompido: usa padrão */ }
  return resolveConfig(stored);
}

export async function getActiveRoom(db: D1Database, userId: string): Promise<string | null> {
  return (await db.prepare('SELECT code FROM active_rooms WHERE user_id = ?').bind(userId).first<{ code: string }>())?.code ?? null;
}

export async function setActiveRoom(db: D1Database, userId: string, code: string | null): Promise<void> {
  await (code === null
    ? db.prepare('DELETE FROM active_rooms WHERE user_id = ?').bind(userId)
    : db.prepare('INSERT INTO active_rooms (user_id, code) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET code = excluded.code').bind(userId, code)
  ).run();
}

/** Remove a associação só se ainda apontar para esta sala (não apaga a sala nova de quem já trocou). */
export async function clearActiveRoom(db: D1Database, userIds: string[], code: string): Promise<void> {
  if (!userIds.length) return;
  await db.batch(userIds.map((id) => db.prepare('DELETE FROM active_rooms WHERE user_id = ? AND code = ?').bind(id, code)));
}

export interface AuditInput {
  matchId: string; code: string; finishedAt: number; record: unknown;
  players: { userId: string; nickname: string; average: number; rank: string; won: boolean }[];
}

/** Auditoria + linhas de histórico numa transação (batch do D1 é atômico). Idempotente por match_id. */
export async function saveAudit(db: D1Database, a: AuditInput): Promise<void> {
  await db.batch([
    db.prepare('INSERT OR IGNORE INTO match_audits (match_id, code, record, finished_at) VALUES (?, ?, ?, ?)').bind(a.matchId, a.code, JSON.stringify(a.record), a.finishedAt),
    ...a.players.map((p) => db.prepare('INSERT OR IGNORE INTO match_players (match_id, user_id, nickname, average, rank, won, finished_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(a.matchId, p.userId, p.nickname, p.average, p.rank, p.won ? 1 : 0, a.finishedAt)),
  ]);
}
