export type DomainErrorCode =
  | 'INVALID_ATTRIBUTE'
  | 'SLOT_TAKEN'
  | 'NO_ACTIVE_DRAW'
  | 'DRAW_ALREADY_ACTIVE'
  | 'DRAW_MISMATCH'
  | 'CHARACTER_ALREADY_USED'
  | 'BOARD_COMPLETE'
  | 'INVALID_CONFIG'
  | 'INVALID_ATTRIBUTE_VALUES'
  | 'ROOM_FULL'
  | 'ROOM_NOT_FOUND'
  | 'NOT_HOST'
  | 'NOT_MEMBER'
  | 'WRONG_PHASE'
  | 'NOT_ENOUGH_PLAYERS'
  | 'POOL_TOO_SMALL'
  | 'CANNOT_KICK_SELF'
  | 'INVALID_SETTINGS'
  | 'ALREADY_IN_ROOM'
  | 'NO_ACTIVE_ROOM'
  | 'REVEAL_FAILED'
  | 'ROUND_NOT_OPEN';

export class DomainError extends Error {
  constructor(public readonly code: DomainErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'DomainError';
  }
}
