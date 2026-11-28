import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { GameRoom } from '../../domain/match/game-room';
import { MatchAudit, MatchAuditDocument } from './match-audit.schema';

@Injectable()
export class AuditService {
  private readonly logger = new Logger('Audit');
  constructor(@InjectModel(MatchAudit.name) private readonly model: Model<MatchAuditDocument>) {}

  /** Nunca derruba a partida: falha de auditoria é logada. */
  async record(room: GameRoom): Promise<void> {
    try {
      const r = room.toAuditRecord();
      const nick = new Map(r.players.map((p) => [p.id, p.nickname]));
      const winners = new Set(r.result!.winnerIds);
      await this.model.create({
        ...r,
        summary: r.result!.players.map((p) => ({ playerId: p.playerId, nickname: nick.get(p.playerId) ?? '?', average: p.average, rank: p.rank, won: winners.has(p.playerId) && !r.result!.isDraw })),
      });
      this.logger.log(JSON.stringify({ event: 'match.audited', matchId: r.matchId, players: r.players.length }));
    } catch (e) {
      this.logger.error(JSON.stringify({ event: 'match.audit_failed', matchId: room.matchId, message: (e as Error).message }));
    }
  }

  history(playerId: string, limit = 20) {
    return this.model
      .find({ 'summary.playerId': playerId }).sort({ finishedAt: -1 }).limit(Math.min(limit, 50))
      .select('matchId code summary finishedAt commitment seed -_id').lean();
  }

  leaderboard(limit = 50) {
    return this.model.aggregate([
      { $unwind: '$summary' },
      { $group: { _id: '$summary.playerId', nickname: { $last: '$summary.nickname' }, games: { $sum: 1 }, wins: { $sum: { $cond: ['$summary.won', 1, 0] } }, avg: { $avg: '$summary.average' } } },
      { $sort: { wins: -1, avg: -1 } },
      { $limit: Math.min(limit, 100) },
      { $project: { _id: 0, playerId: '$_id', nickname: 1, games: 1, wins: 1, avg: { $round: ['$avg', 2] } } },
    ]);
  }
}
