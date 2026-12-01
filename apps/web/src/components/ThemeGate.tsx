'use client';
import { useEffect } from 'react';
import { useGame } from '@/stores/game';

/** Só desenha as páginas depois de aplicar o tema do admin (no máximo 1,5 s), para não piscar nomes e cores antigos. */
export function ThemeGate({ children }: { children: React.ReactNode }) {
  const ready = useGame((s) => s.themeReady);
  const loadTheme = useGame((s) => s.loadTheme);
  useEffect(() => { void loadTheme(); }, [loadTheme]);
  return ready ? <>{children}</> : null;
}
