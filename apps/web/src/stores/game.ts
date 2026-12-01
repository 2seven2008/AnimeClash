import { Ack, DEFAULT_THEME, EVENTS, RoomView, ShowcaseCharacter, ThemeConfig } from '@anime-rank/shared';
import { create } from 'zustand';
import { api, ApiError, Session, wsBase } from '@/lib/api';
import { applyTheme } from '@/lib/theme';

/** 'connected' = pronto para jogar; 'disconnected' = a conexão da sala caiu e estamos tentando voltar. */
type Status = 'idle' | 'connecting' | 'connected' | 'disconnected';

interface GameState {
  session: Session | null;
  hydrated: boolean;
  status: Status;
  room: RoomView | null;
  serverOffset: number;
  queued: boolean;
  notice: string | null;
  hydrate: () => Promise<void>;
  setSession: (s: Session) => void;
  logout: () => void;
  /** Depois do login/recarga: volta para a sala em que o jogador estava. */
  connect: () => void;
  request: <T extends object = object>(event: string, payload?: unknown) => Promise<Ack<T>>;
  setQueued: (q: boolean) => void;
  dismissNotice: () => void;
  /** Personagens públicos usados como "figurantes" na roleta (sem atributos). */
  showcase: ShowcaseCharacter[];
  loadShowcase: () => void;
  /** Tema do admin (nomes, cores, textos). themeReady: já tentou carregar (com sucesso ou não). */
  theme: ThemeConfig;
  themeReady: boolean;
  loadTheme: () => Promise<void>;
  setTheme: (t: ThemeConfig) => void;
}

const ACK_TIMEOUT_MS = 8000;
const NOTICES: Record<string, string> = { kicked: 'Você foi removido da sala.', closed: 'O anfitrião encerrou a sala.' };
type AnyAck = Ack<Record<string, unknown>>;

// Conexões vivem fora do estado React (não disparam renderização).
let roomWs: WebSocket | null = null;
let roomCode: string | null = null; // sala que queremos manter conectada
let queueWs: WebSocket | null = null;
let seq = 0;
let retries = 0;
const pending = new Map<string, (a: AnyAck) => void>();
let showcaseLoading = false;
let connected = false;

function failPending(error: string) {
  for (const resolve of pending.values()) resolve({ ok: false, error });
  pending.clear();
}

/** Envia { id, t, d } e espera o ack com o mesmo id. */
function send(ws: WebSocket | null, event: string, payload?: unknown): Promise<AnyAck> {
  if (!ws || ws.readyState !== WebSocket.OPEN) return Promise.resolve({ ok: false, error: 'OFFLINE' });
  const id = `c${++seq}`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => { pending.delete(id); resolve({ ok: false, error: 'TIMEOUT' }); }, ACK_TIMEOUT_MS);
    pending.set(id, (a) => { clearTimeout(timer); resolve(a); });
    ws.send(JSON.stringify(payload === undefined ? { id, t: event } : { id, t: event, d: payload }));
  });
}

export const useGame = create<GameState>((set, get) => {
  function closeRoom() {
    roomCode = null;
    const ws = roomWs;
    roomWs = null;
    failPending('OFFLINE');
    try { ws?.close(1000); } catch { /* já fechado */ }
  }

  /** Abre (ou reabre) o WebSocket da sala. Resolve quando chega o primeiro estado ou a recusa do servidor. */
  function openRoom(code: string): Promise<AnyAck> {
    if (roomWs && roomCode === code && roomWs.readyState === WebSocket.OPEN && get().room?.code === code) return Promise.resolve({ ok: true, code });
    closeRoom();
    roomCode = code;
    set({ status: get().room ? 'disconnected' : 'connecting' });
    return new Promise((resolve) => {
      let settled = false;
      const done = (a: AnyAck) => { if (!settled) { settled = true; resolve(a); } };
      const ws = new WebSocket(`${wsBase()}/ws/room/${encodeURIComponent(code)}`); // o cookie de sessão vai junto
      roomWs = ws;
      ws.onopen = () => { retries = 0; set({ status: 'connected' }); };
      ws.onmessage = (e) => {
        let m: { id?: string; t?: string; d?: { reason?: string } & Partial<RoomView> } & Record<string, unknown>;
        try { m = JSON.parse(String(e.data)); } catch { return; }
        if (m.id && pending.has(m.id)) { pending.get(m.id)!(m as unknown as AnyAck); pending.delete(m.id); return; }
        if (m.t === 'room:state') {
          const room = m.d as RoomView;
          set({ room, queued: false, serverOffset: room.serverNow - Date.now() });
          done({ ok: true, code });
        } else if (m.t === 'room:closed') {
          const reason = m.d?.reason ?? 'closed';
          roomCode = null;
          set({ room: null, notice: NOTICES[reason] ?? null });
          if (reason === 'UNAUTHORIZED') { get().logout(); set({ notice: 'UNAUTHORIZED' }); }
          done({ ok: false, error: reason });
        }
      };
      ws.onclose = (e) => {
        if (roomWs !== ws) return; // conexão antiga, já substituída
        roomWs = null;
        failPending('OFFLINE');
        const stillWanted = roomCode === code && get().room?.code === code && e.code !== 1000 && e.code !== 4000;
        if (!stillWanted) { set({ status: get().session ? 'connected' : 'idle' }); done({ ok: false, error: e.reason || 'OFFLINE' }); return; }
        // Caiu a rede no meio da partida: tenta voltar (o servidor devolve o mesmo estado).
        set({ status: 'disconnected' });
        const wait = Math.min(4000, 500 * 2 ** retries++);
        setTimeout(() => { if (roomCode === code) void openRoom(code); }, wait);
      };
    });
  }

  function joinQueue(): Promise<AnyAck> {
    closeRoom();
    set({ room: null });
    return new Promise((resolve) => {
      const ws = new WebSocket(`${wsBase()}/ws/queue`);
      queueWs = ws;
      ws.onopen = () => { set({ queued: true }); resolve({ ok: true }); };
      ws.onmessage = (e) => {
        let m: { t?: string; d?: { code?: string; error?: string } };
        try { m = JSON.parse(String(e.data)); } catch { return; }
        if (m.t === 'queue:matched' && m.d?.code) { queueWs = null; set({ queued: false }); void openRoom(m.d.code); }
        if (m.t === 'queue:error') set({ queued: false, notice: m.d?.error === 'POOL_TOO_SMALL' ? 'Não há personagens suficientes aprovados.' : 'Não foi possível montar a partida.' });
        if (m.t === 'room:closed') resolve({ ok: false, error: (m.d as { reason?: string })?.reason ?? 'OFFLINE' });
      };
      ws.onclose = () => { if (queueWs === ws) { queueWs = null; set({ queued: false }); } resolve({ ok: false, error: 'OFFLINE' }); };
    });
  }

  return {
    session: null, hydrated: false, status: 'idle', room: null, serverOffset: 0, queued: false, notice: null,

    hydrate: async () => {
      try { localStorage.removeItem('animeclash.session'); localStorage.removeItem('kakuzuke.session'); } catch { /* tokens antigos: não usados mais */ }
      const session = await api.me().catch(() => null);
      set({ session, hydrated: true, status: session ? 'connected' : 'idle' });
    },
    setSession: (session) => { connected = false; set({ session, status: 'connected' }); },
    logout: () => {
      closeRoom();
      try { queueWs?.close(1000); } catch { /* já fechado */ }
      queueWs = null; connected = false;
      void api.logout().catch(() => undefined);
      set({ session: null, room: null, status: 'idle', queued: false });
    },

    connect: () => {
      if (!get().session || connected) return;
      connected = true;
      void api.activeRoom().then(({ code }) => { if (code) void openRoom(code); }).catch(() => undefined);
    },

    request: async <T extends object>(event: string, payload?: unknown): Promise<Ack<T>> => {
      const p = payload as Record<string, unknown> | undefined;
      switch (event) {
        case EVENTS.roomCreate:
          try {
            const { code } = await api.createRoom({ maxPlayers: Number(p?.maxPlayers), roundSeconds: (p?.roundSeconds as number | null | undefined) ?? null });
            return (await openRoom(code)) as Ack<T>;
          } catch (e) { return { ok: false, error: e instanceof ApiError ? e.code : 'OFFLINE' }; }
        case EVENTS.roomJoin:
          return (await openRoom(String(p?.code ?? '').trim().toUpperCase())) as Ack<T>;
        case EVENTS.queueJoin:
          return (await joinQueue()) as Ack<T>;
        case EVENTS.queueLeave:
          try { queueWs?.close(1000); } catch { /* já fechado */ }
          queueWs = null; set({ queued: false });
          return { ok: true } as Ack<T>;
        case EVENTS.roomLeave: {
          const ack = await send(roomWs, event);
          if (ack.ok) { closeRoom(); set({ room: null, status: 'connected' }); }
          return ack as Ack<T>;
        }
        default:
          return (await send(roomWs, event, payload)) as Ack<T>;
      }
    },

    setQueued: (queued) => set({ queued }),
    dismissNotice: () => set({ notice: null }),

    theme: DEFAULT_THEME,
    themeReady: false,
    loadTheme: async () => {
      // Sem resposta em 1,5 s segue com o tema padrão: o jogo não fica preso esperando.
      const t = await Promise.race([api.publicConfig().then((c) => c.theme).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
      get().setTheme(t ?? get().theme); // sempre aplica: as molduras vêm do tema
      set({ themeReady: true });
    },
    setTheme: (theme) => { applyTheme(theme); set({ theme }); },

    showcase: [],
    loadShowcase: () => {
      if (showcaseLoading || get().showcase.length) return;
      showcaseLoading = true;
      api.showcase().then((showcase) => set({ showcase })).catch(() => undefined).finally(() => { showcaseLoading = false; });
    },
  };
});
