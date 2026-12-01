import { ATTRIBUTES, Attribute, DEFAULT_EFFECTS, EffectsConfig, MatchResultView, PlacedCharacter, RoomView, TOTAL_ROUNDS } from '@anime-rank/shared';
import { GameRoom } from './game-room';

/**
 * Visão pública de uma sala para UM jogador. É a única saída de dados de sala para clientes,
 * usada pelo NestJS e pelo Durable Object. Atributos e semente só aparecem em `result`,
 * que só existe depois do fim da partida.
 */

/** Ids de personagem cujos dados públicos a visão precisa. */
export function characterIdsInView(room: GameRoom): string[] {
  const ids = new Set<string>();
  for (const p of room.playerList) {
    if (p.board.activeDraw) ids.add(p.board.activeDraw.characterId);
    Object.values(p.board.snapshot()).forEach((c) => c && ids.add(c));
  }
  room.result?.players.forEach((p) => Object.values(p.slots).forEach((s) => ids.add(s.characterId)));
  return [...ids];
}

export function buildRoomView(room: GameRoom, me: string, info: ReadonlyMap<string, PlacedCharacter>, now: number): RoomView {
  const pub = (id: string): PlacedCharacter => {
    const c = info.get(id);
    return c ? { name: c.name, anime: c.anime, rarity: c.rarity, imageUrl: c.imageUrl } : { name: '???', anime: '???', rarity: 'comum', imageUrl: null };
  };
  const boardView = (snap: Record<Attribute, string | null>) =>
    Object.fromEntries(ATTRIBUTES.map((a: Attribute) => [a, snap[a] ? pub(snap[a]!) : null])) as RoomView['me']['board'];
  const myBoard = room.boardOf(me);
  const draw = myBoard.activeDraw;
  const nick = new Map(room.playerList.map((p) => [p.id, p.nickname]));
  let result: MatchResultView | null = null;
  if (room.result) {
    result = {
      winnerIds: room.result.winnerIds, isDraw: room.result.isDraw,
      verification: { matchId: room.matchId, commitment: room.commitment!, seed: room.seedHex! },
      players: room.result.players.map((p) => ({
        playerId: p.playerId, nickname: nick.get(p.playerId) ?? '?', sum: p.sum, average: p.average, rank: p.rank, categoriesWon: p.categoriesWonList,
        slots: Object.fromEntries(ATTRIBUTES.map((a) => [a, { character: pub(p.slots[a].characterId), value: p.slots[a].value }])) as MatchResultView['players'][number]['slots'],
      })),
    };
  }
  return {
    code: room.code, phase: room.phase, hostId: room.hostId, settings: room.settings, commitment: room.commitment,
    round: room.round, totalRounds: TOTAL_ROUNDS, roundEndsAt: room.roundEndsAt, serverNow: now,
    timeline: room.timeline,
    effects: (room.presentation as EffectsConfig | null) ?? DEFAULT_EFFECTS,
    players: room.playerList.map((p) => ({
      id: p.id, nickname: p.nickname, connected: p.connected, isHost: p.id === room.hostId,
      filled: Object.values(p.board.snapshot()).filter(Boolean).length,
      placedThisRound: room.phase === 'playing' && !p.board.activeDraw,
      board: boardView(p.board.snapshot()),
      current: p.board.activeDraw ? pub(p.board.activeDraw.characterId) : null,
    })),
    me: {
      id: me,
      draw: draw ? { drawId: draw.drawId, ...pub(draw.characterId) } : null,
      board: boardView(myBoard.snapshot()),
      freeSlots: myBoard.freeSlots(),
    },
    result,
  };
}
