import 'reflect-metadata';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { GameGateway } from '../src/modules/game/game.gateway';
import { GameService } from '../src/modules/game/game.service';
import { AdminCharactersController } from '../src/modules/characters/admin-characters.controller';

/** Garante que o grafo REAL de módulos resolve (sem Mongo): conexão trocada por um stub. */
describe('AppModule (grafo real de injeção)', () => {
  it('compila e inicializa com store em memória quando REDIS_URL está ausente', async () => {
    process.env.MONGO_URI = 'mongodb://stub/none';
    process.env.JWT_SECRET = 'y'.repeat(40);
    delete process.env.REDIS_URL;
    const stubModel = () => ({});
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(getConnectionToken())
      .useValue({ model: stubModel, models: {}, on: () => undefined, once: () => undefined, close: async () => undefined })
      .compile();
    const app = mod.createNestApplication();
    await app.init();
    expect(app.get(GameService)).toBeDefined();
    expect(app.get(GameGateway)).toBeDefined();
    expect(app.get(AdminCharactersController)).toBeDefined();
    await app.close();
  });
});
