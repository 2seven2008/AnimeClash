import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GameConfig, GameConfigSchema } from './game-config.schema';
import { GameConfigService } from './game-config.service';

@Module({
  imports: [MongooseModule.forFeature([{ name: GameConfig.name, schema: GameConfigSchema }])],
  providers: [GameConfigService],
  exports: [GameConfigService],
})
export class GameConfigModule {}
