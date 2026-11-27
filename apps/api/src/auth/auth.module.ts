import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AuthSessionGuard } from './auth-session.guard.js';
import { PermissionsGuard } from './permissions.guard.js';
import { MustChangePasswordGuard } from './must-change-password.guard.js';
import { AuthOriginGuard } from './auth-origin.guard.js';
import { ApiKeyService } from './api-key.service.js';
import { ApiKeyGuard } from './api-key.guard.js';
import { DualAuthGuard } from './dual-auth.guard.js';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthSessionGuard,
    PermissionsGuard,
    MustChangePasswordGuard,
    AuthOriginGuard,
    ApiKeyService,
    ApiKeyGuard,
    DualAuthGuard,
  ],
  exports: [
    AuthSessionGuard,
    PermissionsGuard,
    MustChangePasswordGuard,
    AuthOriginGuard,
    ApiKeyService,
    ApiKeyGuard,
    DualAuthGuard,
  ],
})
export class AuthModule {}
