import { Controller, Get } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { SkipThrottle } from '@nestjs/throttler';
import { Connection } from 'mongoose';

/** Verificação de saúde para o provedor de hospedagem (ex.: Render healthCheckPath). Não expõe dados. */
@Controller('health')
@SkipThrottle()
export class HealthController {
  constructor(@InjectConnection() private readonly db: Connection) {}

  @Get() check() {
    return { ok: true, db: this.db.readyState === 1 ? 'up' : 'down' };
  }
}
