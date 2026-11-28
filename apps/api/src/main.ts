import 'dotenv/config';
import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { AppModule } from './app.module';

async function bootstrap() {
  const prod = process.env.NODE_ENV === 'production';
  const origins = process.env.WEB_ORIGIN?.split(',').map((o) => o.trim()).filter(Boolean);
  if (prod && !origins?.length) throw new Error('WEB_ORIGIN é obrigatório em produção (URL do site, ex.: https://meu-jogo.onrender.com)');

  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Atrás do proxy do Render/Heroku/etc.: usa o IP real do cliente (rate limit por jogador, não por proxy).
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? (prod ? 1 : 0)));
  app.use(helmet());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableCors({ origin: origins ?? false });
  app.enableShutdownHooks();
  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port, '0.0.0.0');
  new Logger('Bootstrap').log(`API ouvindo na porta ${port} (origens permitidas: ${origins?.join(', ') ?? 'nenhuma'})`);
}
bootstrap();
