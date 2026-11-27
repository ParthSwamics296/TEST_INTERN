import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import type { AuthenticatedRequest } from './auth-session.guard.js';
import { AuthSessionGuard } from './auth-session.guard.js';
import { AuthOriginGuard } from './auth-origin.guard.js';
import { LoginDto } from './dto/login.dto.js';

const COOKIE_NAME = 'rcxos_session';

function cookieOptions(req?: Request) {
  const isHttps =
    process.env.COOKIE_SECURE === 'true' ||
    process.env.NODE_ENV === 'production' ||
    Boolean(req?.headers['x-forwarded-proto'] === 'https') ||
    Boolean(req?.headers.origin?.startsWith('https:')) ||
    Boolean(req?.headers.referer?.startsWith('https:'));
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'lax' as const,
    path: '/',
    ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
  };
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthOriginGuard)
  async login(
    @Body() dto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.login(
      dto,
      request.ip,
      request.get('user-agent'),
    );

    const maxAge = Math.max(0, result.expiresAt.getTime() - Date.now());

    response.cookie(COOKIE_NAME, result.token, {
      ...cookieOptions(request),
      expires: result.expiresAt,
      maxAge,
    });

    return {
      user: result.user,
      expiresAt: result.expiresAt,
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthOriginGuard)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.authService.logout(request.cookies?.[COOKIE_NAME]);

    response.clearCookie(COOKIE_NAME, cookieOptions());

    return { success: true };
  }

  @Get('me')
  @UseGuards(AuthSessionGuard)
  me(@Req() request: AuthenticatedRequest) {
    return { user: request.authUser };
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthOriginGuard, AuthSessionGuard)
  async changePassword(
    @Body() dto: ChangePasswordDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const user = request.authUser;

    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }

    await this.authService.changePassword(
      user.accountId,
      dto.currentPassword,
      dto.newPassword,
      request.cookies?.rcxos_session,
    );

    return { success: true };
  }
}
