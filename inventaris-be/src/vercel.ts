import type { IncomingMessage, ServerResponse } from 'node:http';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Express } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';

let cachedServer: Express | null = null;
let serverPromise: Promise<Express> | null = null;

async function bootstrapServer(): Promise<Express> {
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

  await app.init();

  const server = app.getHttpAdapter().getInstance() as Express;
  cachedServer = server;
  return server;
}

async function getServer(): Promise<Express> {
  if (cachedServer) {
    return cachedServer;
  }

  if (!serverPromise) {
    serverPromise = bootstrapServer().catch((err: unknown) => {
      serverPromise = null;
      throw err;
    });
  }

  return serverPromise;
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const server = await getServer();
  server(req, res);
}
