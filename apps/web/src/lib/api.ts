import type { AttributeValues, EffectsConfig, Rarity, ShowcaseCharacter, ThemeConfig } from '@anime-rank/shared';

/**
 * Endereço do Worker. Produção: mesma origem do site (''). Desenvolvimento: mesmo host da página na porta 8787,
 * para o cookie SameSite=Strict funcionar e `localhost` / `127.0.0.1` serem dois jogadores diferentes no mesmo PC.
 * NEXT_PUBLIC_API_URL sobrescreve as duas regras.
 */
export function apiBase(): string {
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') return `${window.location.protocol}//${window.location.hostname}:8787`;
  return '';
}

/** Mesma base, em ws:// ou wss://. */
export function wsBase(): string {
  const base = apiBase() || (typeof window !== 'undefined' ? window.location.origin : '');
  return base.replace(/^http/, 'ws');
}

export interface User { id: string; nickname: string; role: 'player' | 'admin' }
/** A sessão vive num cookie HttpOnly (o JavaScript não lê o token); aqui só fica quem está logado. */
export interface Session { user: User }

export type CharacterStatus = 'draft' | 'review' | 'approved';
export interface AdminCharacter {
  _id: string; name: string; anime: string; description: string; imageUrl: string | null; imageLicense: string | null;
  rarity: Rarity; tags: string[]; categories: string[]; status: CharacterStatus; version: number; attributes: AttributeValues;
}
export type CharacterInput = Pick<AdminCharacter, 'name' | 'anime' | 'rarity' | 'attributes'> & Partial<Pick<AdminCharacter, 'description' | 'tags' | 'categories'>> & { imageUrl?: string; imageLicense?: string };
export interface AdminConfig { rarityWeights: Record<Rarity, number>; rankThresholds: { rank: string; min: number }[]; effects: EffectsConfig; theme: ThemeConfig }

export class ApiError extends Error { constructor(public code: string, public detail?: string) { super(code); } }

type Init = Omit<RequestInit, 'body'> & { body?: unknown };

async function call<T>(path: string, init: Init = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${apiBase()}${path}`, {
      ...init,
      credentials: 'include', // envia o cookie de sessão
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      headers: init.body === undefined ? undefined : { 'Content-Type': 'application/json' },
    });
  } catch { throw new ApiError('OFFLINE'); }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(body?.error ?? (res.status === 400 ? 'INVALID_PAYLOAD' : res.status === 429 ? 'RATE_LIMITED' : res.status === 403 ? 'FORBIDDEN' : 'UNKNOWN'), body?.message);
  }
  return body as T;
}

export const api = {
  guest: (nickname: string) => call<Session>('/api/auth/guest', { method: 'POST', body: { nickname } }),
  adminLogin: (username: string, password: string) => call<Session>('/api/auth/admin', { method: 'POST', body: { username, password } }),
  logout: () => call<void>('/api/auth/logout', { method: 'POST' }),
  me: () => call<Session>('/api/me'),
  activeRoom: () => call<{ code: string | null }>('/api/me/active-room'),
  createRoom: (settings: { maxPlayers: number; roundSeconds: number | null }) => call<{ code: string }>('/api/rooms', { method: 'POST', body: settings }),
  // públicos (sem atributos)
  publicConfig: () => call<{ effects: EffectsConfig; theme: ThemeConfig }>('/api/public/config'),
  showcase: () => call<ShowcaseCharacter[]>('/api/public/characters'),
};

/** Somente admin (o servidor confere o papel em cada chamada). */
export const adminApi = {
  getConfig: () => call<AdminConfig>('/api/admin/config'),
  updateConfig: (patch: Partial<AdminConfig>) => call<AdminConfig>('/api/admin/config', { method: 'PATCH', body: patch }),
  listCharacters: () => call<AdminCharacter[]>('/api/admin/characters'),
  createCharacter: (c: CharacterInput) => call<AdminCharacter>('/api/admin/characters', { method: 'POST', body: c }),
  updateCharacter: (id: string, c: Partial<CharacterInput>) => call<AdminCharacter>(`/api/admin/characters/${encodeURIComponent(id)}`, { method: 'PATCH', body: c }),
  setStatus: (id: string, status: CharacterStatus) => call<AdminCharacter>(`/api/admin/characters/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: { status } }),
  deleteCharacter: (id: string) => call<void>(`/api/admin/characters/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
