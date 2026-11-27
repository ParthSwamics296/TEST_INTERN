import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';

@Injectable()
export class AuthOriginGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const originHeader = request.headers.origin;
    const refererHeader = request.headers.referer;

    let origin = typeof originHeader === 'string' && originHeader ? originHeader : '';
    if (!origin && typeof refererHeader === 'string' && refererHeader) {
      try {
        origin = new URL(refererHeader).origin;
      } catch {
        // Ignore parse error
      }
    }

    // If no origin or referer provided, check if the request is internal/proxied from localhost or configured internal IPs
    if (!origin) {
      const clientIp = request.ip || request.socket.remoteAddress || '';
      const isLocalIp =
        clientIp === '127.0.0.1' ||
        clientIp === '::1' ||
        clientIp === '::ffff:127.0.0.1' ||
        clientIp.includes('127.0.0.1');
      if (isLocalIp) {
        return true;
      }
      const allowedIps = (process.env.INTERNAL_ALLOWED_IPS ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (allowedIps.some((ip) => clientIp === ip || clientIp.startsWith(ip))) {
        return true;
      }
    }

    const customAllowed = [
      ...(process.env.AUTH_ALLOWED_ORIGINS ?? '').split(','),
      ...(process.env.CORS_ORIGIN ?? '').split(','),
    ]
      .map((value) => value.trim())
      .filter(Boolean);

    const defaultLocalOrigins = [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'https://localhost:3000',
      'https://127.0.0.1:3000',
    ];

    const allowedOrigins = [...defaultLocalOrigins, ...customAllowed];

    if (origin) {
      if (allowedOrigins.includes(origin)) {
        return true;
      }

      try {
        const originUrl = new URL(origin);
        if (
          originUrl.hostname === 'localhost' ||
          originUrl.hostname === '127.0.0.1'
        ) {
          return true;
        }

        // Check if origin matches any custom configured origin or hostname
        const matchesConfigured = customAllowed.some((allowed) => {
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
        if (matchesConfigured) {
          return true;
        }

        const hostHeader = (
          (request.headers['x-forwarded-host'] as string) ??
          request.headers.host ??
          ''
        ).split(':')[0];

        if (hostHeader && originUrl.hostname === hostHeader) {
          return true;
        }
      } catch {
        // Ignore invalid URL parse
      }
    }

    throw new ForbiddenException('Request origin is not allowed');
  }
}
