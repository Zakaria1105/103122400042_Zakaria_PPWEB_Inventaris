import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const configService = app.get(ConfigService);

  const rawCorsOrigin =
    configService.get<string>('CORS_ORIGIN') ?? process.env.CORS_ORIGIN ?? '';
  const parsedOrigins = rawCorsOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const corsOrigin =
    parsedOrigins.length > 0 ? parsedOrigins : 'http://localhost:5173';

  app.set('trust proxy', 1);
  app.use(helmet());
  app.enableCors({ origin: corsOrigin });
  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: 100,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  const rawPort = (
    configService.get<string>('PORT') ??
    process.env.PORT ??
    ''
  ).trim();
  const parsedPort = rawPort ? Number(rawPort) : 3001;
  const port =
    Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3001;

  await app.listen(port);
}
void bootstrap();

