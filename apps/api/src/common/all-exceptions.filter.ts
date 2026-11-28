import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { DomainError, DomainErrorCode } from '../domain/errors';

const DOMAIN_STATUS: Record<DomainErrorCode, HttpStatus> = {
  INVALID_ATTRIBUTE: HttpStatus.BAD_REQUEST,
  INVALID_ATTRIBUTE_VALUES: HttpStatus.BAD_REQUEST,
  INVALID_CONFIG: HttpStatus.BAD_REQUEST,
  SLOT_TAKEN: HttpStatus.CONFLICT,
  NO_ACTIVE_DRAW: HttpStatus.CONFLICT,
  DRAW_ALREADY_ACTIVE: HttpStatus.CONFLICT,
  DRAW_MISMATCH: HttpStatus.FORBIDDEN,
  CHARACTER_ALREADY_USED: HttpStatus.CONFLICT,
  BOARD_COMPLETE: HttpStatus.CONFLICT,
  ROOM_FULL: HttpStatus.CONFLICT,
  ROOM_NOT_FOUND: HttpStatus.NOT_FOUND,
  NOT_HOST: HttpStatus.FORBIDDEN,
  NOT_MEMBER: HttpStatus.FORBIDDEN,
  WRONG_PHASE: HttpStatus.CONFLICT,
  NOT_ENOUGH_PLAYERS: HttpStatus.CONFLICT,
  POOL_TOO_SMALL: HttpStatus.CONFLICT,
  CANNOT_KICK_SELF: HttpStatus.BAD_REQUEST,
  INVALID_SETTINGS: HttpStatus.BAD_REQUEST,
  ALREADY_IN_ROOM: HttpStatus.CONFLICT,
  NO_ACTIVE_ROOM: HttpStatus.NOT_FOUND,
  REVEAL_FAILED: HttpStatus.INTERNAL_SERVER_ERROR,
  ROUND_NOT_OPEN: HttpStatus.CONFLICT,
};

/** Tratamento centralizado de erros: nunca vaza stack trace nem detalhes internos. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse();
    if (exception instanceof DomainError) {
      // Mensagem só para erros de configuração (texto escrito por nós, útil no painel admin).
      const detail = exception.code === 'INVALID_CONFIG' && exception.message !== exception.code ? { message: exception.message } : {};
      res.status(DOMAIN_STATUS[exception.code]).json({ error: exception.code, ...detail });
      return;
    }
    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      res.status(exception.getStatus()).json(typeof body === 'string' ? { error: body } : body);
      return;
    }
    this.logger.error(JSON.stringify({ event: 'unhandled', message: (exception as Error)?.message }));
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ error: 'INTERNAL_ERROR' });
  }
}
