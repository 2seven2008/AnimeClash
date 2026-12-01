import { ATTRIBUTES, RARITIES, ThemeConfig } from '@anime-rank/shared';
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
    + RARITIES.map((r) => `.rarity-${r}{--rc:${theme.rarities[r].color}}`).join('');
}
