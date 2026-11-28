import type { AttributeValues, EffectsConfig, Rarity, ShowcaseCharacter } from '@anime-rank/shared';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export interface Session { accessToken: string; user: { id: string; nickname: string } }
export interface HistoryItem { matchId: string; code: string; finishedAt: number; summary: { playerId: string; nickname: string; average: number; rank: string; won: boolean }[] }
export interface LeaderRow { playerId: string; nickname: string; games: number; wins: number; avg: number }

export type CharacterStatus = 'draft' | 'review' | 'approved';
export interface AdminCharacter {
  _id: string; name: string; anime: string; description: string; imageUrl: string | null; imageLicense: string | null;
  rarity: Rarity; tags: string[]; categories: string[]; status: CharacterStatus; version: number; attributes: AttributeValues;
}
export type CharacterInput = Pick<AdminCharacter, 'name' | 'anime' | 'rarity' | 'attributes'> & Partial<Pick<AdminCharacter, 'description' | 'tags' | 'categories'>> & { imageUrl?: string; imageLicense?: string };
export interface AdminConfig { rarityWeights: Record<Rarity, number>; rankThresholds: { rank: string; min: number }[]; effects: EffectsConfig }

export class ApiError extends Error { constructor(public code: string, public detail?: string) { super(code); } }

type Init = Omit<RequestInit, 'body'> & { token?: string; body?: unknown };

async function call<T>(path: string, init: Init = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      headers: { 'Content-Type': 'application/json', ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}) },
    });
  } catch { throw new ApiError('OFFLINE'); }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = Array.isArray(body?.message) ? body.message.join('; ') : body?.message;
    throw new ApiError(body?.error ?? (res.status === 400 ? 'INVALID_PAYLOAD' : res.status === 429 ? 'RATE_LIMITED' : res.status === 403 ? 'FORBIDDEN' : 'UNKNOWN'), msg);
  }
  return body as T;
}

export const api = {
  register: (email: string, nickname: string, password: string) => call<Session>('/auth/register', { method: 'POST', body: { email, nickname, password } }),
  guest: (nickname: string) => call<Session>('/auth/guest', { method: 'POST', body: { nickname } }),
  login: (email: string, password: string) => call<Session>('/auth/login', { method: 'POST', body: { email, password } }),
  history: (token: string) => call<HistoryItem[]>('/history', { token }),
  leaderboard: (token: string) => call<LeaderRow[]>('/leaderboard', { token }),
  activeRoom: (token: string) => call<{ code: string | null }>('/me/active-room', { token }),
  // públicos (sem atributos)
  publicConfig: () => call<{ effects: EffectsConfig }>('/public/config'),
  showcase: () => call<ShowcaseCharacter[]>('/public/characters'),
};

/** Somente admin (o servidor confere o papel em cada chamada). */
export const adminApi = {
  getConfig: (token: string) => call<AdminConfig>('/admin/config', { token }),
  updateConfig: (token: string, patch: Partial<AdminConfig>) => call<AdminConfig>('/admin/config', { method: 'PATCH', token, body: patch }),
  listCharacters: (token: string) => call<AdminCharacter[]>('/admin/characters', { token }),
  createCharacter: (token: string, c: CharacterInput) => call<AdminCharacter>('/admin/characters', { method: 'POST', token, body: c }),
  updateCharacter: (token: string, id: string, c: Partial<CharacterInput>) => call<AdminCharacter>(`/admin/characters/${encodeURIComponent(id)}`, { method: 'PATCH', token, body: c }),
  setStatus: (token: string, id: string, status: CharacterStatus) => call<AdminCharacter>(`/admin/characters/${encodeURIComponent(id)}/status`, { method: 'PATCH', token, body: { status } }),
  deleteCharacter: (token: string, id: string) => call<void>(`/admin/characters/${encodeURIComponent(id)}`, { method: 'DELETE', token }),
};

/** Lê o papel do JWT só para decidir o que MOSTRAR. A autorização real é sempre do servidor. */
export function roleOf(token: string | undefined): 'admin' | 'player' | null {
  if (!token) return null;
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(decodeURIComponent(escape(atob(part)))) as { role?: string };
    return json.role === 'admin' ? 'admin' : 'player';
  } catch { return null; }
}
