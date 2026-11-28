import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { AuditService } from './audit.service';
import { MatchAudit, MatchAuditSchema } from './match-audit.schema';
import { StatsController } from './stats.controller';

@Module({
  imports: [AuthModule, MongooseModule.forFeature([{ name: MatchAudit.name, schema: MatchAuditSchema }])],
  controllers: [StatsController],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
