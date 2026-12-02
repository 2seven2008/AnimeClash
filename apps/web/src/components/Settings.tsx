'use client';
import { useEffect, useState } from 'react';
import { isDark, setDark } from '@/lib/colorMode';
import { isMuted, setMuted, sfx } from '@/lib/sfx';
import { Icon } from './ui/Icon';
import { Sheet } from './ui/Sheet';

function Switch({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
      className="flex w-full items-center justify-between gap-4 border-[3px] border-ink bg-panel2 p-3 text-left">
      <span>
        <span className="block font-display text-2xl">{label}</span>
        <span className="block text-xs font-semibold text-ink/60">{hint}</span>
      </span>
      <span aria-hidden className={`relative h-8 w-14 shrink-0 border-[3px] border-ink transition-colors ${on ? 'bg-marker' : 'bg-panel'}`}>
        <span className={`absolute top-0.5 h-5 w-5 bg-ink transition-[left] ${on ? 'left-[26px]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}

/** Botão de engrenagem que abre as configurações do jogador (som e modo escuro). */
export function SettingsButton({ className = '' }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [sound, setSound] = useState(true);
  const [dark, setDarkState] = useState(false);
  useEffect(() => { if (open) { setSound(!isMuted()); setDarkState(isDark()); } }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Configurações" title="Configurações" className={`chip grid h-11 w-11 shrink-0 place-items-center ${className}`}>
        <Icon name="gear" className="h-5 w-5" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Configurações">
        <div className="flex flex-col gap-3">
          <Switch label="Sons" hint="Efeitos da roleta, revelação e resultado." on={sound}
            onChange={(v) => { setMuted(!v); setSound(v); if (v) sfx('select'); }} />
          <Switch label="Modo escuro" hint="Papel preto com traço claro." on={dark}
            onChange={(v) => { setDark(v); setDarkState(v); }} />
        </div>
      </Sheet>
    </>
  );
}
