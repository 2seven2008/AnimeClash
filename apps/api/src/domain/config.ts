import { ATTRIBUTES, DEFAULT_EFFECTS, DEFAULT_THEME, EFFECT_LIMITS, effectOf, EffectsConfig, HEX_COLOR, RANKS, RARITIES, RARITY_EFFECTS, RankLetter, Rarity, RarityEffect, THEME_LIMITS, ThemeConfig, RARITY_FRAMES, RarityFrame } from '@anime-rank/shared';
import { DEFAULT_RANK_THRESHOLDS, DEFAULT_RARITY_WEIGHTS, RankThreshold } from './defaults';
import { assertValidWeights, RarityWeights } from './draw/weighted-draw';
import { DomainError } from './errors';
import { RoundTiming } from './match/game-room';
import { assertValidThresholds } from './scoring/scoring';

/** Configuração do jogo editável pelo admin. Regras puras: quem persiste é o NestJS (Mongo) ou o Worker (D1). */
export interface EffectiveConfig {
  rarityWeights: RarityWeights;
  rankThresholds: RankThreshold[];
  effects: EffectsConfig;
  theme: ThemeConfig;
}

export interface ConfigPatch {
  rarityWeights?: Partial<RarityWeights>;
  rankThresholds?: { rank: string; min: number }[];
  effects?: Partial<EffectsConfig>;
  theme?: unknown;
}

export interface StoredConfig { rarityWeights?: unknown; rankThresholds?: unknown; effects?: unknown; theme?: unknown }

const BOOL_KEYS = ['buttonsIntro', 'rouletteEnabled', 'containerEnabled', 'screenShake', 'particles'] as const;

/** Valida e normaliza efeitos. Campos desconhecidos são rejeitados. */
export function validateEffects(base: EffectsConfig, patch: Record<string, unknown>): EffectsConfig {
  const next: EffectsConfig = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (k in EFFECT_LIMITS) {
      const [min, max] = EFFECT_LIMITS[k as keyof typeof EFFECT_LIMITS];
      if (!Number.isInteger(v) || (v as number) < min || (v as number) > max) throw new DomainError('INVALID_CONFIG', `${k} deve ser inteiro entre ${min} e ${max}`);
      (next as unknown as Record<string, unknown>)[k] = v;
    } else if ((BOOL_KEYS as readonly string[]).includes(k)) {
      if (typeof v !== 'boolean') throw new DomainError('INVALID_CONFIG', `${k} deve ser verdadeiro/falso`);
      (next as unknown as Record<string, unknown>)[k] = v;
    } else if (k === 'rarityEffects') {
      if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new DomainError('INVALID_CONFIG', 'rarityEffects deve ser um objeto');
      const merged = { ...base.rarityEffects };
      for (const [r, eff] of Object.entries(v)) {
        if (!RARITIES.includes(r as Rarity)) throw new DomainError('INVALID_CONFIG', `Raridade desconhecida: ${r}`);
        if (!RARITY_EFFECTS.includes(eff as RarityEffect)) throw new DomainError('INVALID_CONFIG', `Efeito inválido para ${r}`);
        merged[r as Rarity] = eff as RarityEffect;
      }
      next.rarityEffects = merged;
    } else if (k === 'containerMinRarity') {
      continue; // formato antigo salvo antes do efeito por raridade: ignorado
    } else {
      throw new DomainError('INVALID_CONFIG', `Efeito desconhecido: ${k}`);
    }
  }
  return next;
}

const bad = (msg: string): never => { throw new DomainError('INVALID_CONFIG', msg); };
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number, what: string, allowEmpty = false) => {
  if (typeof v !== 'string') return bad(`${what} deve ser texto`);
  const t = v.trim();
  if ((!allowEmpty && !t) || t.length > max) return bad(`${what} deve ter ${allowEmpty ? 'até' : 'de 1 a'} ${max} caracteres`);
  return t;
};
const color = (v: unknown, what: string) => (typeof v === 'string' && HEX_COLOR.test(v) ? v.toLowerCase() : bad(`${what}: use uma cor no formato #rrggbb`));

/** Aplica uma alteração parcial do tema, validando cada campo. Chaves desconhecidas são rejeitadas. */
export function validateTheme(base: ThemeConfig, patch: unknown): ThemeConfig {
  if (!isObj(patch)) return bad('tema deve ser um objeto');
  const next: ThemeConfig = structuredClone(base);
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'accent') next.accent = color(v, 'Cor de destaque');
    else if (k === 'rarities' || k === 'attributes') {
      if (!isObj(v)) bad(`${k} deve ser um objeto`);
      const ids: readonly string[] = k === 'rarities' ? RARITIES : ATTRIBUTES;
      for (const [id, fields] of Object.entries(v as Record<string, unknown>)) {
        if (!ids.includes(id)) bad(`Item desconhecido em ${k}: ${id}`);
        if (!isObj(fields)) bad(`${id} deve ser um objeto`);
        const item = (next[k] as Record<string, Record<string, unknown>>)[id];
        for (const [field, value] of Object.entries(fields as Record<string, unknown>)) {
          if (field === 'label') item.label = text(value, THEME_LIMITS.label, `Nome de ${id}`);
          else if (field === 'color') item.color = color(value, `Cor de ${id}`);
          else if (field === 'hint' && k === 'attributes') item.hint = text(value, THEME_LIMITS.hint, `Descrição de ${id}`, true);
          else if (field === 'frame' && k === 'rarities') item.frame = RARITY_FRAMES.includes(value as RarityFrame) ? value : bad(`Moldura inválida em ${id}`);
          else if (field === 'gradient' && k === 'rarities') {
            const [min, max] = THEME_LIMITS.gradientColors;
            if (!Array.isArray(value) || value.length < min || value.length > max) bad(`Gradiente de ${id}: use de ${min} a ${max} cores`);
            item.gradient = (value as unknown[]).map((c) => color(c, `Gradiente de ${id}`));
          }
          else bad(`Campo desconhecido em ${id}: ${field}`);
        }
      }
    } else if (k === 'texts') {
      if (!isObj(v)) bad('texts deve ser um objeto');
      for (const [field, value] of Object.entries(v as Record<string, unknown>)) {
        if (field !== 'tagline' && field !== 'taglineHighlight') bad(`Texto desconhecido: ${field}`);
        next.texts[field as 'tagline'] = text(value, THEME_LIMITS.text, 'Texto da tela inicial', true);
      }
    } else bad(`Campo de tema desconhecido: ${k}`);
  }
  return next;
}

/** Converte efeitos em tempos que o servidor impõe a cada rodada. */
export function timingFrom(e: EffectsConfig): RoundTiming {
  return {
    introMs: e.countdownSeconds * 1000,
    rollMs: e.rouletteEnabled ? e.rouletteMs : 0,
    highlightMs: e.containerEnabled ? e.containerMs : 0,
    highlightRarities: RARITIES.filter((r) => effectOf(e, r) === 'container'),
  };
}

/** Configuração efetiva a partir do que está salvo (ou nada salvo). Valor salvo inválido cai no padrão. */
export function resolveConfig(stored: StoredConfig | null | undefined): EffectiveConfig {
  let effects = DEFAULT_EFFECTS;
  try { effects = validateEffects(DEFAULT_EFFECTS, (stored?.effects as Record<string, unknown> | undefined) ?? {}); } catch { /* usa padrão */ }
  let theme = DEFAULT_THEME;
  try { theme = validateTheme(DEFAULT_THEME, stored?.theme ?? {}); } catch { /* usa padrão */ }
  return {
    rarityWeights: { ...DEFAULT_RARITY_WEIGHTS, ...(stored?.rarityWeights as Partial<RarityWeights> | undefined) },
    rankThresholds: (stored?.rankThresholds as RankThreshold[] | undefined) ?? DEFAULT_RANK_THRESHOLDS,
    effects,
    theme,
  };
}

/** Aplica uma alteração do admin, validando tudo. Lança DomainError('INVALID_CONFIG'). */
export function applyConfigPatch(current: EffectiveConfig, patch: ConfigPatch): EffectiveConfig {
  const next: EffectiveConfig = { ...current };
  if (patch.rarityWeights) {
    for (const k of Object.keys(patch.rarityWeights)) {
      if (!RARITIES.includes(k as Rarity)) throw new DomainError('INVALID_CONFIG', `Raridade desconhecida: ${k}`);
    }
    next.rarityWeights = { ...current.rarityWeights, ...patch.rarityWeights };
    assertValidWeights(next.rarityWeights);
  }
  if (patch.rankThresholds) {
    if (patch.rankThresholds.some((t) => !RANKS.includes(t.rank as RankLetter))) throw new DomainError('INVALID_CONFIG', 'Rank desconhecido');
    next.rankThresholds = patch.rankThresholds as RankThreshold[];
    assertValidThresholds(next.rankThresholds);
  }
  if (patch.effects) next.effects = validateEffects(current.effects, patch.effects as Record<string, unknown>);
  if (patch.theme !== undefined) next.theme = validateTheme(current.theme, patch.theme);
  return next;
}
