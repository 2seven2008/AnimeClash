import { ATTRIBUTES, Attribute } from '@anime-rank/shared';
import { DomainError } from '../errors';

export interface ActiveDraw {
  drawId: string;
  characterId: string;
}

export interface PlaceResult {
  duplicate: boolean;
  attribute: Attribute;
  characterId: string;
}

export interface BoardSnapshot {
  slots: Partial<Record<Attribute, string>>;
  active: ActiveDraw | null;
  processed: Record<string, PlaceResult>;
}

/**
 * Tabuleiro de UM jogador. Regras de negócio puras, sem I/O.
 * O chamador (serviço) é responsável por serializar acessos (lock) por jogador.
 */
export class PlayerBoard {
  private readonly slots = new Map<Attribute, string>();
  private readonly usedCharacterIds = new Set<string>();
  private readonly processed = new Map<string, PlaceResult>();
  private active: ActiveDraw | null = null;

  get isComplete(): boolean {
    return this.slots.size === ATTRIBUTES.length;
  }
  get activeDraw(): ActiveDraw | null {
    return this.active;
  }
  get usedIds(): ReadonlySet<string> {
    return this.usedCharacterIds;
  }
  freeSlots(): Attribute[] {
    return ATTRIBUTES.filter((a) => !this.slots.has(a));
  }
  snapshot(): Record<Attribute, string | null> {
    return Object.fromEntries(ATTRIBUTES.map((a) => [a, this.slots.get(a) ?? null])) as Record<Attribute, string | null>;
  }

  toJSON(): BoardSnapshot {
    return {
      slots: Object.fromEntries(this.slots) as BoardSnapshot['slots'],
      active: this.active,
      processed: Object.fromEntries(this.processed),
    };
  }

  static fromJSON(s: BoardSnapshot): PlayerBoard {
    const b = new PlayerBoard();
    for (const [attr, id] of Object.entries(s.slots)) {
      if (ATTRIBUTES.includes(attr as Attribute) && typeof id === 'string') {
        b.slots.set(attr as Attribute, id);
        b.usedCharacterIds.add(id);
      }
    }
    b.active = s.active;
    for (const [k, v] of Object.entries(s.processed)) b.processed.set(k, v);
    return b;
  }

  receiveDraw(draw: ActiveDraw): void {
    if (this.isComplete) throw new DomainError('BOARD_COMPLETE');
    if (this.active) throw new DomainError('DRAW_ALREADY_ACTIVE');
    if (this.usedCharacterIds.has(draw.characterId)) throw new DomainError('CHARACTER_ALREADY_USED');
    this.active = draw;
  }

  place(requestId: string, drawId: string, attribute: string): PlaceResult {
    const previous = this.processed.get(requestId);
    if (previous) return { ...previous, duplicate: true }; // idempotência
    if (!ATTRIBUTES.includes(attribute as Attribute)) throw new DomainError('INVALID_ATTRIBUTE');
    if (!this.active) throw new DomainError('NO_ACTIVE_DRAW');
    if (this.active.drawId !== drawId) throw new DomainError('DRAW_MISMATCH');
    const attr = attribute as Attribute;
    if (this.slots.has(attr)) throw new DomainError('SLOT_TAKEN');

    const { characterId } = this.active;
    this.slots.set(attr, characterId);
    this.usedCharacterIds.add(characterId);
    this.active = null;
    const result: PlaceResult = { duplicate: false, attribute: attr, characterId };
    this.processed.set(requestId, result);
    return result;
  }
}
