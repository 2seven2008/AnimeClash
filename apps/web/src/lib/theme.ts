import { ATTRIBUTES, RARITIES, ThemeConfig } from '@anime-rank/shared';

type RarityTheme = ThemeConfig['rarities'][keyof ThemeConfig['rarities']];

/** Estilo da moldura de uma raridade (também usado na prévia do admin). */
export function frameStyle(r: RarityTheme): Record<string, string> {
  if (r.frame === 'glow') return { boxShadow: `0 0 0 2px ${r.color}, 0 0 28px 2px ${r.color}99` };
  if (r.frame === 'gradient') return {
    background: `conic-gradient(from var(--a, 0deg), ${[...r.gradient, r.gradient[0]].join(', ')})`,
    boxShadow: `0 0 44px 5px ${r.gradient[0]}88`, animation: 'spin 4.5s linear infinite',
  };
  return {};
}
const css = (s: Record<string, string>) => Object.entries(s).map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}:${v}`).join(';');
import { ATTR_COLOR, ATTR_HINT, ATTR_LABEL, RARITY_LABEL } from './labels';

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ');

/**
 * Aplica o tema do admin: nomes vão para os mapas de `labels.ts` (lidos pelos componentes ao desenhar)
 * e as cores viram variáveis CSS (--accent e --rc de cada raridade). As cores já foram validadas no servidor.
 */
export function applyTheme(theme: ThemeConfig): void {
  for (const r of RARITIES) RARITY_LABEL[r] = theme.rarities[r].label;
  for (const a of ATTRIBUTES) { ATTR_LABEL[a] = theme.attributes[a].label; ATTR_HINT[a] = theme.attributes[a].hint; ATTR_COLOR[a] = theme.attributes[a].color; }
  if (typeof document === 'undefined') return;
  let el = document.getElementById('theme-vars');
  if (!el) { el = document.createElement('style'); el.id = 'theme-vars'; document.head.appendChild(el); }
  el.textContent = `:root{--accent:${theme.accent};--accent-rgb:${rgb(theme.accent)}}`
    + RARITIES.map((r) => `.rarity-${r}{--rc:${theme.rarities[r].color}}.rarity-${r} .card-frame{${css(frameStyle(theme.rarities[r]))}}`).join('')
    + '@media (prefers-reduced-motion: reduce){.card-frame{animation:none!important}}';
}
