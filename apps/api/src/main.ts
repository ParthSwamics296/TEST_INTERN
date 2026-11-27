import { config } from 'dotenv';
import { resolve } from 'node:path';

// Load .env with override so local .env variables take precedence over stale OS/system env vars
config({ path: resolve(process.cwd(), 'apps/api/.env'), override: true });
config({ path: resolve(process.cwd(), '.env'), override: true });
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.use((req: { url: string }, _res: unknown, next: () => void) => {
    if (req.url.startsWith('/api/backend/')) {
      req.url = req.url.replace('/api/backend/', '/api/');
    } else if (req.url === '/api/backend') {
      req.url = '/api';
    } else if (req.url.startsWith('/backend/')) {
      req.url = req.url.replace('/backend/', '/');
    }
    next();
  });

  app.setGlobalPrefix('api');
  const allowedOriginsList = [
    ...(process.env.AUTH_ALLOWED_ORIGINS ?? '').split(','),
    ...(process.env.CORS_ORIGIN ?? '').split(','),
  ]
    .map((s) => s.trim())
    .filter(Boolean);

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin) return callback(null, true);
      try {
        const originUrl = new URL(origin);
        const isLocal =
          originUrl.hostname === 'localhost' ||
          originUrl.hostname === '127.0.0.1';
        if (isLocal) return callback(null, true);

        const isConfigured = allowedOriginsList.some((allowed) => {
          try {
            const allowedUrl = new URL(allowed);
            return allowedUrl.hostname === originUrl.hostname;
          } catch {
            return (
              origin === allowed ||
              originUrl.hostname === allowed ||
              origin.includes(allowed)
            );
          }
        });
        callback(null, isConfigured);
      } catch {
        callback(null, false);
      }
    },
    credentials: true,
  });
  app.use(cookieParser());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.enableShutdownHooks();

  const port = process.env.PORT ?? 3001;
  const host = process.env.HOST ?? '0.0.0.0';
  await app.listen(port, host);
}

await bootstrap();
