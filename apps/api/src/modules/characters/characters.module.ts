import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { AdminCharactersController } from './admin-characters.controller';
import { Character, CharacterSchema } from './character.schema';
import { CharactersService } from './characters.service';
import { PublicCharactersController } from './public-characters.controller';

@Module({
  imports: [AuthModule, MongooseModule.forFeature([{ name: Character.name, schema: CharacterSchema }])],
  controllers: [AdminCharactersController, PublicCharactersController],
  providers: [CharactersService],
  exports: [CharactersService],
})
export class CharactersModule {}
