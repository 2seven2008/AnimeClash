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

// ---------- Efeitos visuais (configuráveis pelo admin) ----------
/** O que acontece quando a roleta para numa raridade: nada, brilho atrás da carta, ou o container completo. */
export const RARITY_EFFECTS = ['none', 'glow', 'container'] as const;
export type RarityEffect = (typeof RARITY_EFFECTS)[number];

export interface EffectsConfig {
  /** Contagem regressiva antes da 1ª rodada (0 = desligada). */
  countdownSeconds: number;
  /** Animação de entrada das caixas de atributo depois da contagem. */
  buttonsIntro: boolean;
  /** Roleta (caça-níquel) ao receber cada personagem. */
  rouletteEnabled: boolean;
  rouletteMs: number;
  /** Quantos personagens passam na roleta antes de parar (só visual). */
  rouletteItems: number;
  /** Liga/desliga todos os efeitos de raridade. */
  containerEnabled: boolean;
  /** Efeito de cada raridade. Só "container" acrescenta tempo (containerMs) antes de liberar a escolha. */
  rarityEffects: Record<Rarity, RarityEffect>;
  containerMs: number;
  /** Tremor de tela e partículas no efeito de container. */
  screenShake: boolean;
  particles: boolean;
}

export const DEFAULT_EFFECTS: EffectsConfig = {
  countdownSeconds: 5,
  buttonsIntro: true,
  rouletteEnabled: true,
  rouletteMs: 3000,
  rouletteItems: 28,
  containerEnabled: true,
  rarityEffects: { comum: 'none', incomum: 'none', raro: 'none', epico: 'glow', lendario: 'container', mitico: 'container', secreto: 'container' },
  containerMs: 2200,
  screenShake: true,
  particles: true,
};

/** Limites aceitos pelo servidor (o painel admin usa os mesmos). */
export const EFFECT_LIMITS = {
  countdownSeconds: [0, 10],
  rouletteMs: [800, 8000],
  rouletteItems: [8, 80],
  containerMs: [500, 6000],
} as const;

export const rarityRank = (r: Rarity) => RARITIES.indexOf(r);

/** Efeito que vale para a raridade (respeita a chave geral). Usado pelo servidor (tempo) e pelo site (desenho). */
export const effectOf = (fx: EffectsConfig, r: Rarity): RarityEffect => (fx.containerEnabled ? fx.rarityEffects?.[r] ?? 'none' : 'none');

/** Dados públicos de um personagem para a vitrine da roleta (sem id e sem atributos). */
export type ShowcaseCharacter = PlacedCharacter;

/** Linha do tempo da rodada, definida pelo servidor. Antes de `opensAt` o servidor recusa escolhas. */
export interface RoundTimeline {
  /** Fim da contagem inicial (só na 1ª rodada; senão null). */
  countdownEndsAt: number | null;
  rollStartsAt: number;
  rollEndsAt: number;
  opensAt: number;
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
  timeline: RoundTimeline | null;
  /** Efeitos fixados no início da partida (iguais para todos). */
  effects: EffectsConfig;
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
  roomRematch: 'room:rematch',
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
export * from './protocol';

// ---------- Tema (nomes, cores e textos configuráveis pelo admin) ----------
/** Só a aparência: os ids de raridades e atributos são fixos (fazem parte do banco e da pontuação). */
/** Moldura da carta: nenhuma, brilho na cor da raridade, ou gradiente giratório com as cores escolhidas. */
export const RARITY_FRAMES = ['none', 'glow', 'gradient'] as const;
export type RarityFrame = (typeof RARITY_FRAMES)[number];

export interface ThemeConfig {
  /** Cor de destaque do jogo (botões principais, VS, seleção). */
  accent: string;
  rarities: Record<Rarity, { label: string; color: string; frame: RarityFrame; gradient: string[] }>;
  attributes: Record<Attribute, { label: string; hint: string; color: string }>;
  texts: { tagline: string; taglineHighlight: string };
}

export const DEFAULT_THEME: ThemeConfig = {
  accent: '#ffd60a',
  rarities: {
    comum: { label: 'Comum', color: '#9aa1b2', frame: 'none', gradient: ['#9aa1b2', '#4a4f5c'] },
    incomum: { label: 'Incomum', color: '#2fd17f', frame: 'none', gradient: ['#2fd17f', '#0e6b3c'] },
    raro: { label: 'Raro', color: '#3d8bff', frame: 'none', gradient: ['#3d8bff', '#103a80'] },
    epico: { label: 'Épico', color: '#b266ff', frame: 'glow', gradient: ['#b266ff', '#5a1a99'] },
    lendario: { label: 'Lendário', color: '#ffb020', frame: 'glow', gradient: ['#ffb020', '#8a5200'] },
    mitico: { label: 'Mítico', color: '#ff3d5a', frame: 'gradient', gradient: ['#ff3d5a', '#ff9a3d', '#ff3d5a', '#7a1030'] },
    secreto: { label: 'Secreto', color: '#ffffff', frame: 'gradient', gradient: ['#ff6ec7', '#ffe66d', '#5cf2c4', '#6ec6ff', '#b18cff'] },
  },
  attributes: {
    forca: { label: 'Força', hint: 'Poder físico e capacidade destrutiva', color: '#ffffff' },
    velocidade: { label: 'Velocidade', hint: 'Movimento, combate e reação', color: '#ffffff' },
    resistencia: { label: 'Resistência', hint: 'Aguentar dano, regenerar, sobreviver', color: '#ffffff' },
    inteligencia: { label: 'Inteligência', hint: 'Estratégia, análise e conhecimento', color: '#ffffff' },
    habilidade: { label: 'Habilidade', hint: 'Técnicas, poderes e versatilidade', color: '#ffffff' },
  },
  texts: { tagline: 'Personagens aleatórios. Atributos secretos.', taglineHighlight: 'Só no fim você descobre quem venceu.' },
};

/** Limites de tamanho do tema (servidor valida; o painel usa os mesmos). */
export const THEME_LIMITS = { label: 20, hint: 80, text: 120, gradientColors: [2, 6] } as const;
export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
