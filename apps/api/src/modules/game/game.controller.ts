import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/auth.guard';
import { GameService } from './game.service';

@Controller('me')
@UseGuards(JwtAuthGuard)
export class GameController {
  constructor(private readonly game: GameService) {}
  /** Permite ao cliente retomar a partida após recarregar a página. */
  @Get('active-room') async activeRoom(@Req() req: { user: { sub: string } }) { return { code: await this.game.getActiveCode(req.user.sub) }; }
}
