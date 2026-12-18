import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FARMORA_BRAND } from '@farmora/shared';
import { AppModule } from './app.module.js';

function validateProductionEnvironment(): void {
  if (process.env.NODE_ENV !== 'production') {
    return;
  }

  const requiredSecrets = [
    'DATABASE_URL',
    'JWT_ACCESS_SECRET',
    'JWT_REFRESH_SECRET',
    'AUTH_TOKEN_PEPPER',
    'STORAGE_SIGNING_SECRET',
  ];
  for (const key of requiredSecrets) {
    const val = process.env[key]?.trim();
    if (!val || val.length < 16 || val.includes('replace-with-')) {
      throw new Error(
        `Production startup aborted: invalid or missing environment variable ${key}.`,
      );
    }
  }

  const corsRaw = process.env.CORS_ORIGINS?.trim();
  if (!corsRaw || corsRaw === '*') {
    throw new Error(
      'Production startup aborted: CORS_ORIGINS must list explicit allowed HTTPS origins.',
    );
  }
}

function applySecurityHeaders(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=()',
  );
  if (process.env.NODE_ENV === 'production' || req.secure) {
    res.setHeader(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains',
    );
  }
  next();
}

async function bootstrap() {
  validateProductionEnvironment();

  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);
  const expressApp = app.getHttpAdapter().getInstance() as express.Express;

  expressApp.disable('x-powered-by');
  expressApp.set('trust proxy', 1);
  expressApp.use(applySecurityHeaders);
  expressApp.use(express.json({ limit: '1mb' }));
  expressApp.use(express.urlencoded({ extended: true, limit: '1mb' }));

  app.setGlobalPrefix(FARMORA_BRAND.apiPrefix);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const corsOrigins = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',').map((origin) => origin.trim())
    : ['http://localhost:3000', 'http://localhost:8081'];

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  });

  // Public images only; private KYC documents are stored outside /uploads in uploads-private/
  const uploadsDir = path.resolve(process.cwd(), 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  app.use(
    '/uploads',
    express.static(uploadsDir, {
      maxAge: process.env.NODE_ENV === 'production' ? '1d' : 0,
      fallthrough: true,
    }),
  );

  app.enableShutdownHooks();

  const port = Number(process.env.API_PORT ?? process.env.PORT ?? 4000);
  const host = process.env.API_HOST ?? '0.0.0.0';
  await app.listen(port, host);
  logger.log(`FARMORA API listening on ${host}:${port}`);
}

await bootstrap();
