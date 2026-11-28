import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/auth.guard';
import { AuditService } from './audit.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class StatsController {
  constructor(private readonly audit: AuditService) {}

  @Get('history') history(@Req() req: { user: { sub: string } }, @Query('limit') limit?: string) {
    return this.audit.history(req.user.sub, Number(limit) || 20);
  }
  @Get('leaderboard') leaderboard() { return this.audit.leaderboard(); }
}
