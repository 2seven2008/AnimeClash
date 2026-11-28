import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { AdminCharactersController } from './admin-characters.controller';
import { Character, CharacterSchema } from './character.schema';
import { CharactersService } from './characters.service';

@Module({
  imports: [AuthModule, MongooseModule.forFeature([{ name: Character.name, schema: CharacterSchema }])],
  controllers: [AdminCharactersController],
  providers: [CharactersService],
  exports: [CharactersService],
})
export class CharactersModule {}
