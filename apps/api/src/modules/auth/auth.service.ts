import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import {
  AuthTokens,
  AuthUser,
  LoginDto,
  ForgotPasswordDto,
  ResetPasswordDto,
} from '@brewcrate/shared';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  async validateUserCredentials(dto: LoginDto): Promise<AuthUser> {
    const user = await (this.prisma.client as any).user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isMatch = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // Update lastLoginAt
    await (this.prisma.client as any).user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      isActive: user.isActive,
    };
  }

  async generateTokens(user: AuthUser, familyId?: string): Promise<{ tokens: AuthTokens; rawRefreshToken: string }> {
    const payload = { sub: user.id, email: user.email, role: user.role };
    const accessToken = this.jwtService.sign(payload, {
      secret: this.configService.get<string>('JWT_ACCESS_SECRET'),
      expiresIn: this.configService.get<string>('JWT_ACCESS_EXPIRES_IN', '15m'),
    });

    const rawRefreshToken = crypto.randomBytes(40).toString('hex');
    const tokenHash = this.hashToken(rawRefreshToken);
    const resolvedFamilyId = familyId || crypto.randomUUID();

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // 7 days

    await (this.prisma.client as any).refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        familyId: resolvedFamilyId,
        isRevoked: false,
        expiresAt,
      },
    });

    return {
      tokens: {
        accessToken,
        refreshToken: rawRefreshToken,
        expiresIn: 15 * 60, // 15 minutes
      },
      rawRefreshToken,
    };
  }

  async refreshTokens(rawRefreshToken: string): Promise<{ tokens: AuthTokens; user: AuthUser; rawRefreshToken: string }> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token is required');
    }

    const tokenHash = this.hashToken(rawRefreshToken);
    const existingToken = await (this.prisma.client as any).refreshToken.findFirst({
      where: { tokenHash },
      include: { user: true },
    });

    if (!existingToken) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Requirement 3: Refresh Token Reuse Detection
    if (existingToken.isRevoked) {
      this.logger.warn(`Compromised refresh token reused for familyId: ${existingToken.familyId}. Revoking family.`);
      // Invalidate all tokens in the entire family immediately!
      await (this.prisma.client as any).refreshToken.updateMany({
        where: { familyId: existingToken.familyId },
        data: { isRevoked: true },
      });
      throw new UnauthorizedException('Compromised session detected. Please log in again.');
    }

    if (new Date() > existingToken.expiresAt) {
      throw new UnauthorizedException('Refresh token has expired');
    }

    // Revoke the used token (rotation)
    await (this.prisma.client as any).refreshToken.update({
      where: { id: existingToken.id },
      data: { isRevoked: true },
    });

    const user: AuthUser = {
      id: existingToken.user.id,
      email: existingToken.user.email,
      name: existingToken.user.name,
      role: existingToken.user.role,
      isActive: existingToken.user.isActive,
    };

    if (!user.isActive) {
      throw new UnauthorizedException('User account is deactivated');
    }

    // Issue new token in the same family
    const generated = await this.generateTokens(user, existingToken.familyId);
    return { ...generated, user };
  }

  async revokeSession(rawRefreshToken: string): Promise<void> {
    if (!rawRefreshToken) return;
    const tokenHash = this.hashToken(rawRefreshToken);
    const token = await (this.prisma.client as any).refreshToken.findFirst({
      where: { tokenHash },
    });

    if (token) {
      await (this.prisma.client as any).refreshToken.updateMany({
        where: { familyId: token.familyId },
        data: { isRevoked: true },
      });
    }
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<{ message: string; resetToken?: string }> {
    const user = await (this.prisma.client as any).user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (!user) {
      return { message: 'If an account exists, a reset instruction has been sent.' };
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);

    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 1); // 1 hour validity

    await (this.prisma.client as any).passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    this.logger.log(`Password reset token generated for user ${user.email}: ${rawToken}`);
    return {
      message: 'If an account exists, a reset instruction has been sent.',
      resetToken: process.env.NODE_ENV !== 'production' ? rawToken : undefined,
    };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    const tokenHash = this.hashToken(dto.token);
    const resetRecord = await (this.prisma.client as any).passwordResetToken.findFirst({
      where: { tokenHash, usedAt: null },
    });

    if (!resetRecord || new Date() > resetRecord.expiresAt) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    await (this.prisma.client as any).$transaction([
      (this.prisma.client as any).user.update({
        where: { id: resetRecord.userId },
        data: { passwordHash },
      }),
      (this.prisma.client as any).passwordResetToken.update({
        where: { id: resetRecord.id },
        data: { usedAt: new Date() },
      }),
      // Revoke all existing sessions on password change
      (this.prisma.client as any).refreshToken.updateMany({
        where: { userId: resetRecord.userId },
        data: { isRevoked: true },
      }),
    ]);

    return { message: 'Password has been reset successfully.' };
  }
}
