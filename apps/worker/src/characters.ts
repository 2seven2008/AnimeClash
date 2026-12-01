import { ATTRIBUTES, AttributeValues, RARITIES } from '@anime-rank/shared';
import { z } from 'zod';

/** Personagens no D1. Regras iguais às do backend antigo (CharactersService + DTOs). */

const attrs = z.object(Object.fromEntries(ATTRIBUTES.map((a) => [a, z.number().int().min(0).max(100)])) as Record<(typeof ATTRIBUTES)[number], z.ZodNumber>).strict();
const base = {
  name: z.string().trim().min(1).max(120),
  anime: z.string().trim().min(1).max(120),
  description: z.string().max(2000).optional(),
  imageUrl: z.string().url().startsWith('https://').optional(),
  imageLicense: z.string().max(200).optional(),
  rarity: z.enum(RARITIES),
  tags: z.array(z.string().max(60)).max(20).optional(),
  categories: z.array(z.string().max(60)).max(20).optional(),
  attributes: attrs,
};
export const CreateCharacterSchema = z.object(base).strict();
export const UpdateCharacterSchema = z.object(base).partial().strict();
export const StatusSchema = z.object({ status: z.enum(['draft', 'review', 'approved']) }).strict();
export type CharacterInput = z.infer<typeof CreateCharacterSchema>;

interface Row {
  id: string; name: string; anime: string; description: string; image_url: string | null; image_license: string | null;
  rarity: string; tags: string; categories: string; status: string; version: number;
  forca: number; velocidade: number; resistencia: number; inteligencia: number; habilidade: number;
}

/** Formato que o painel admin já usa (`_id`, como vinha do Mongo). Inclui atributos: só para rotas admin. */
const toAdmin = (r: Row) => ({
  _id: r.id, name: r.name, anime: r.anime, description: r.description, imageUrl: r.image_url, imageLicense: r.image_license,
  rarity: r.rarity, tags: JSON.parse(r.tags) as string[], categories: JSON.parse(r.categories) as string[], status: r.status, version: r.version,
  attributes: Object.fromEntries(ATTRIBUTES.map((a) => [a, r[a]])) as AttributeValues,
});

export async function listCharacters(db: D1Database, status?: string) {
  const q = status
    ? db.prepare('SELECT * FROM characters WHERE status = ? ORDER BY anime, name').bind(status)
    : db.prepare('SELECT * FROM characters ORDER BY anime, name');
  return (await q.all<Row>()).results.map(toAdmin);
}

export async function getCharacter(db: D1Database, id: string) {
  const r = await db.prepare('SELECT * FROM characters WHERE id = ?').bind(id).first<Row>();
  return r ? toAdmin(r) : null;
}

/** Novo personagem começa em rascunho, versão 1 (fora do sorteio até ser aprovado). */
export async function createCharacter(db: D1Database, c: CharacterInput, now = Date.now()) {
  const id = crypto.randomUUID();
  await db.prepare(
    `INSERT INTO characters (id, name, anime, description, image_url, image_license, rarity, tags, categories, status, version, ${ATTRIBUTES.join(', ')}, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 1, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, c.name, c.anime, c.description ?? '', c.imageUrl ?? null, c.imageLicense ?? null, c.rarity, JSON.stringify(c.tags ?? []), JSON.stringify(c.categories ?? []),
    ...ATTRIBUTES.map((a) => c.attributes[a]), now, now).run();
  return getCharacter(db, id);
}

/** Mudar atributos sobe a versão e devolve para revisão. Partidas encerradas guardam os valores antigos. */
export async function updateCharacter(db: D1Database, id: string, patch: Partial<CharacterInput>, now = Date.now()) {
  const current = await getCharacter(db, id);
  if (!current) return null;
  const attrsChanged = !!patch.attributes && ATTRIBUTES.some((a) => patch.attributes![a] !== current.attributes[a]);
  const next = { ...current, ...patch, attributes: patch.attributes ?? current.attributes };
  await db.prepare(
    `UPDATE characters SET name = ?, anime = ?, description = ?, image_url = ?, image_license = ?, rarity = ?, tags = ?, categories = ?,
     ${ATTRIBUTES.map((a) => `${a} = ?`).join(', ')}, status = ?, version = ?, updated_at = ? WHERE id = ?`,
  ).bind(next.name, next.anime, next.description, next.imageUrl ?? null, next.imageLicense ?? null, next.rarity, JSON.stringify(next.tags), JSON.stringify(next.categories),
    ...ATTRIBUTES.map((a) => next.attributes[a]), attrsChanged ? 'review' : current.status, current.version + (attrsChanged ? 1 : 0), now, id).run();
  return getCharacter(db, id);
}

export async function setStatus(db: D1Database, id: string, status: string) {
  const res = await db.prepare('UPDATE characters SET status = ?, updated_at = ? WHERE id = ?').bind(status, Date.now(), id).run();
  return res.meta.changes ? getCharacter(db, id) : null;
}

export async function deleteCharacter(db: D1Database, id: string): Promise<boolean> {
  return (await db.prepare('DELETE FROM characters WHERE id = ?').bind(id).run()).meta.changes > 0;
}

/** Vitrine pública da roleta: aprovados, sem id e sem atributos. */
export async function showcase(db: D1Database) {
  const { results } = await db.prepare("SELECT name, anime, rarity, image_url FROM characters WHERE status = 'approved' LIMIT 500")
    .all<{ name: string; anime: string; rarity: string; image_url: string | null }>();
  return results.map((r) => ({ name: r.name, anime: r.anime, rarity: r.rarity, imageUrl: r.image_url }));
}
