import { Ack, EVENTS, RoomView, ShowcaseCharacter } from '@anime-rank/shared';
import { io, Socket } from 'socket.io-client';
import { create } from 'zustand';
import { api, API_URL, Session } from '@/lib/api';

const STORAGE_KEY = 'animeclash.session';
type Status = 'idle' | 'connecting' | 'connected' | 'disconnected';

interface GameState {
  session: Session | null;
  hydrated: boolean;
  status: Status;
  room: RoomView | null;
  serverOffset: number;
  queued: boolean;
  notice: string | null;
  hydrate: () => void;
  setSession: (s: Session) => void;
  logout: () => void;
  connect: () => void;
  request: <T extends object = object>(event: string, payload?: unknown) => Promise<Ack<T>>;
  setQueued: (q: boolean) => void;
  dismissNotice: () => void;
  /** Personagens públicos usados como "figurantes" na roleta (sem atributos). */
  showcase: ShowcaseCharacter[];
  loadShowcase: () => void;
}

let showcaseLoading = false;

let socket: Socket | null = null;

export const useGame = create<GameState>((set, get) => ({
  session: null, hydrated: false, status: 'idle', room: null, serverOffset: 0, queued: false, notice: null,

  hydrate: () => {
    try { const raw = localStorage.getItem(STORAGE_KEY); if (raw) set({ session: JSON.parse(raw) as Session }); } catch { /* storage indisponível */ }
    set({ hydrated: true });
  },
  setSession: (session) => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(session)); } catch { /* ignore */ } set({ session }); },
  logout: () => {
    socket?.close(); socket = null;
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    set({ session: null, room: null, status: 'idle', queued: false });
  },

  connect: () => {
    const { session } = get();
    if (!session || socket) return;
    set({ status: 'connecting' });
    const s = io(API_URL, { auth: { token: session.accessToken }, transports: ['websocket'], reconnectionDelay: 500, reconnectionDelayMax: 4000 });
    socket = s;
    s.on('connect', () => { set({ status: 'connected' }); s.emit(EVENTS.roomResync, undefined, () => undefined); });
    s.on('disconnect', () => set({ status: 'disconnected' }));
    s.on('exception', (e: { error?: string }) => { if (e?.error === 'UNAUTHORIZED') { get().logout(); set({ notice: 'UNAUTHORIZED' }); } });
    s.on(EVENTS.roomState, (room: RoomView) => set({ room, queued: false, serverOffset: room.serverNow - Date.now() }));
    s.on(EVENTS.roomClosed, (e: { reason: string }) => {
      set({ room: null, queued: false, notice: e.reason === 'kicked' ? 'Você foi removido da sala.' : e.reason === 'closed' ? 'O anfitrião encerrou a sala.' : null });
    });
  },

  request: <T extends object>(event: string, payload?: unknown) =>
    new Promise<Ack<T>>((resolve) => {
      if (!socket || !socket.connected) return resolve({ ok: false, error: 'OFFLINE' });
      socket.timeout(8000).emit(event, payload, (err: Error | null, ack: Ack<T>) => resolve(err ? { ok: false, error: 'TIMEOUT' } : ack));
    }),

  setQueued: (queued) => set({ queued }),
  dismissNotice: () => set({ notice: null }),

  showcase: [],
  loadShowcase: () => {
    if (showcaseLoading || get().showcase.length) return;
    showcaseLoading = true;
    api.showcase().then((showcase) => set({ showcase })).catch(() => undefined).finally(() => { showcaseLoading = false; });
  },
}));
