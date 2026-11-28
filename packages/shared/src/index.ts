export const ATTRIBUTES = ['forca', 'velocidade', 'resistencia', 'inteligencia', 'habilidade'] as const;
export type Attribute = (typeof ATTRIBUTES)[number];

export const RARITIES = ['comum', 'incomum', 'raro', 'epico', 'lendario', 'mitico', 'secreto'] as const;
export type Rarity = (typeof RARITIES)[number];

export const RANKS = ['E', 'D', 'C', 'B', 'A', 'S', 'SS'] as const;
export type RankLetter = (typeof RANKS)[number];

export type AttributeValues = Record<Attribute, number>;

/** Único formato de personagem enviado ao cliente durante a partida. */
export interface PublicCharacter {
  drawId: string; // id opaco e descartável do sorteio (NÃO é o id do personagem)
  name: string;
  anime: string;
  rarity: Rarity;
  imageUrl: string | null;
}

// ---------- Multiplayer: visões e eventos (tudo aqui é seguro para o cliente) ----------
export type Phase = 'lobby' | 'playing' | 'finished';
export const TOTAL_ROUNDS = ATTRIBUTES.length;

export interface RoomSettings {
  maxPlayers: number;
  roundSeconds: number | null;
}

/** Personagem já alocado num slot: sem drawId e, claro, sem atributos. */
export type PlacedCharacter = Omit<PublicCharacter, 'drawId'>;

export interface PlayerView {
  id: string;
  nickname: string;
  connected: boolean;
  isHost: boolean;
  filled: number; // quantos slots já preencheu
  placedThisRound: boolean;
  /** Quem cada jogador colocou em cada atributo (público: nome/obra/raridade, nunca valores). */
  board: Record<Attribute, PlacedCharacter | null>;
  /** Personagem que o jogador recebeu nesta rodada e ainda não colocou (sem drawId). */
  current: PlacedCharacter | null;
}

export interface ResultPlayerView {
  playerId: string;
  nickname: string;
  slots: Record<Attribute, { character: PlacedCharacter; value: number }>;
  sum: number;
  average: number;
  rank: RankLetter;
  categoriesWon: Attribute[];
}

export interface MatchResultView {
  players: ResultPlayerView[]; // por colocação
  winnerIds: string[];
  isDraw: boolean;
  verification: { matchId: string; commitment: string; seed: string };
}

export interface RoomView {
  code: string;
  phase: Phase;
  hostId: string;
  settings: RoomSettings;
  commitment: string | null;
  players: PlayerView[];
  round: number;
  totalRounds: number;
  roundEndsAt: number | null;
  serverNow: number;
  me: {
    id: string;
    draw: PublicCharacter | null;
    board: Record<Attribute, PlacedCharacter | null>;
    freeSlots: Attribute[];
  };
  result: MatchResultView | null;
}

export const EVENTS = {
  roomCreate: 'room:create',
  roomJoin: 'room:join',
  roomLeave: 'room:leave',
  roomKick: 'room:kick',
  roomStart: 'room:start',
  roomClose: 'room:close',
  roomSettings: 'room:settings',
  roomResync: 'room:resync',
  gamePlace: 'game:place',
  queueJoin: 'queue:join',
  queueLeave: 'queue:leave',
  // servidor -> cliente
  roomState: 'room:state',
  roomClosed: 'room:closed',
} as const;

export type Ack<T = object> = ({ ok: true } & T) | { ok: false; error: string };
