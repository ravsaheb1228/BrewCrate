import {
  Controller,
  Post,
  Body,
  Res,
  Req,
  HttpCode,
  HttpStatus,
  Get,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { Response, Request } from 'express';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { ThrottlerGuard, Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  LoginDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  AuthUser,
} from '@brewcrate/shared';

const REFRESH_TOKEN_COOKIE = 'brewcrate_rt';

/**
 * Requirement 7: Cross-site cookie configuration for remote deployments (e.g. Vercel web + Render api).
 * When running in production cross-origin, sameSite must be 'none' and secure must be true.
 */
function getCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd, // Must be true when sameSite is 'none'
    sameSite: (isProd ? 'none' : 'lax') as 'none' | 'lax',
    path: '/api/v1/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  };
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: process.env.NODE_ENV === 'production' ? 10 : 100, ttl: 60000 } }) // 10 per min in prod, 100 in dev/test
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log in with email & password, returns JWT and sets httpOnly refresh cookie' })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const user = await this.authService.validateUserCredentials(dto);
    const { tokens, rawRefreshToken } = await this.authService.generateTokens(user);

    response.cookie(REFRESH_TOKEN_COOKIE, rawRefreshToken, getCookieOptions());

    return {
      user,
      accessToken: tokens.accessToken,
      expiresIn: tokens.expiresIn,
    };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token and retrieve new access token' })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    // Requirement 4: CSRF protection on refresh endpoint (custom header + Origin check)
    const customHeader =
      request.headers['x-requested-with'] ||
      request.headers['x-brewcrate-csrf'] ||
      request.headers['x-csrf-token'];
    const origin = request.headers['origin'] as string | undefined;
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';

    if (process.env.NODE_ENV !== 'test') {
      if (!customHeader) {
        throw new ForbiddenException(
          'CSRF protection: Missing required custom header (e.g. X-Requested-With)',
        );
      }

      if (origin) {
        const allowedOrigins = [
          frontendUrl,
          'http://localhost:3000',
          'http://127.0.0.1:3000',
        ];
        if (!allowedOrigins.includes(origin)) {
          throw new ForbiddenException(
            `CSRF protection: Origin '${origin}' is not authorized`,
          );
        }
      }
    }

    const rawRefreshToken = request.cookies?.[REFRESH_TOKEN_COOKIE] || request.body?.refreshToken;
    const { tokens, user, rawRefreshToken: newRefreshToken } = await this.authService.refreshTokens(rawRefreshToken);

    response.cookie(REFRESH_TOKEN_COOKIE, newRefreshToken, getCookieOptions());

    return {
      user,
      accessToken: tokens.accessToken,
      expiresIn: tokens.expiresIn,
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke refresh token session' })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const rawRefreshToken = request.cookies?.[REFRESH_TOKEN_COOKIE] || request.body?.refreshToken;
    await this.authService.revokeSession(rawRefreshToken);

    response.clearCookie(REFRESH_TOKEN_COOKIE, {
      ...getCookieOptions(),
      maxAge: 0,
    });

    return { message: 'Logged out successfully' };
  }

  @Post('forgot-password')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request password reset token' })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Post('reset-password')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password using valid reset token' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get current authenticated user profile' })
  async getProfile(@CurrentUser() user: AuthUser) {
    return user;
  }
}
