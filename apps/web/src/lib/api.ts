export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export interface Session { accessToken: string; user: { id: string; nickname: string } }
export interface HistoryItem { matchId: string; code: string; finishedAt: number; summary: { playerId: string; nickname: string; average: number; rank: string; won: boolean }[] }
export interface LeaderRow { playerId: string; nickname: string; games: number; wins: number; avg: number }

export class ApiError extends Error { constructor(public code: string) { super(code); } }

async function call<T>(path: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}) },
    });
  } catch { throw new ApiError('OFFLINE'); }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(body?.error ?? (res.status === 400 ? 'INVALID_PAYLOAD' : res.status === 429 ? 'RATE_LIMITED' : 'UNKNOWN'));
  return body as T;
}

export const api = {
  register: (email: string, nickname: string, password: string) => call<Session>('/auth/register', { method: 'POST', body: JSON.stringify({ email, nickname, password }) }),
  guest: (nickname: string) => call<Session>('/auth/guest', { method: 'POST', body: JSON.stringify({ nickname }) }),
  login: (email: string, password: string) => call<Session>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  history: (token: string) => call<HistoryItem[]>('/history', { token }),
  leaderboard: (token: string) => call<LeaderRow[]>('/leaderboard', { token }),
  activeRoom: (token: string) => call<{ code: string | null }>('/me/active-room', { token }),
};
