'use client';
import { ATTRIBUTES, Attribute, PlacedCharacter } from '@anime-rank/shared';
import { ATTR_HINT, ATTR_LABEL, RARITY_LABEL } from '@/lib/labels';

interface Props {
  board: Record<Attribute, PlacedCharacter | null>;
  selected: Attribute | null;
  canChoose: boolean;
  onSelect: (a: Attribute) => void;
}

/** Ficha de scouting: cinco slots. Livres são escolhas; ocupados mostram quem já está lá. */
export function SlotSheet({ board, selected, canChoose, onSelect }: Props) {
  return (
    <ul className="flex flex-col gap-3" aria-label="Atributos">
      {ATTRIBUTES.map((a) => {
        const placed = board[a];
        const isSel = selected === a;
        return (
          <li key={a}>
            <button
              type="button"
              disabled={!!placed || !canChoose}
              aria-pressed={isSel}
              onClick={() => onSelect(a)}
              className={`panel w-full p-3 text-left transition-transform ${placed ? 'bg-ink/5 shadow-none' : isSel ? 'translate-x-[2px] translate-y-[2px] bg-marker shadow-panel-sm' : canChoose ? 'hover:-translate-y-0.5' : 'opacity-70'}`}
            >
              <span className="flex items-center justify-between gap-3">
                <span>
                  <span className="block font-display text-lg leading-tight">{ATTR_LABEL[a]}</span>
                  <span className="block text-xs text-ink/65">{ATTR_HINT[a]}</span>
                </span>
                {placed ? (
                  <span className={`rarity-${placed.rarity} flex max-w-[48%] items-center gap-2 text-right`}>
                    <span className="h-8 w-2 shrink-0 rounded-full border-2 border-ink" style={{ background: 'var(--rc)' }} aria-label={RARITY_LABEL[placed.rarity]} />
                    <span className="min-w-0"><span className="block truncate text-sm font-bold">{placed.name}</span><span className="block truncate text-xs text-ink/65">{placed.anime}</span></span>
                  </span>
                ) : (
                  <span aria-hidden className="h-9 w-9 shrink-0 rounded-lg border-[3px] border-dashed border-ink/40" />
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
