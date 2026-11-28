import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { AdminConfigController, PublicConfigController } from './config.controllers';
import { GameConfig, GameConfigSchema } from './game-config.schema';
import { GameConfigService } from './game-config.service';

@Module({
  imports: [AuthModule, MongooseModule.forFeature([{ name: GameConfig.name, schema: GameConfigSchema }])],
  controllers: [AdminConfigController, PublicConfigController],
  providers: [GameConfigService],
  exports: [GameConfigService],
})
export class GameConfigModule {}
