import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { PrismaService } from '../../database/prisma.service';
import { UserRole } from '@brewcrate/shared';

describe('AuthService', () => {
  let service: AuthService;
  let mockPrisma: any;
  let mockJwtService: any;
  let mockConfigService: any;

  beforeEach(async () => {
    mockPrisma = {
      client: {
        user: {
          findUnique: jest.fn(),
          update: jest.fn(),
        },
        refreshToken: {
          create: jest.fn(),
          findFirst: jest.fn(),
          update: jest.fn(),
          updateMany: jest.fn(),
        },
        passwordResetToken: {
          create: jest.fn(),
          findFirst: jest.fn(),
          update: jest.fn(),
        },
      },
    };

    mockJwtService = {
      sign: jest.fn().mockReturnValue('mock_jwt_access_token'),
    };

    mockConfigService = {
      get: jest.fn((key: string, defaultValue?: any) => {
        if (key === 'JWT_ACCESS_SECRET') return 'test_jwt_access_secret_min_32_characters';
        if (key === 'JWT_ACCESS_EXPIRES_IN') return '15m';
        return defaultValue;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: JwtService, useValue: mockJwtService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('validateUserCredentials', () => {
    it('successfully validates user with correct password', async () => {
      const plainPassword = 'CorrectPassword123!';
      const hash = await bcrypt.hash(plainPassword, 10);

      mockPrisma.client.user.findUnique.mockResolvedValue({
        id: 'user-uuid-1',
        email: 'sales.rep@brewcrate.coffee',
        name: 'Sophie Lin',
        passwordHash: hash,
        role: UserRole.SALES_REP,
        isActive: true,
      });

      mockPrisma.client.user.update.mockResolvedValue({});

      const result = await service.validateUserCredentials({
        email: 'sales.rep@brewcrate.coffee',
        password: plainPassword,
      });

      expect(result.id).toBe('user-uuid-1');
      expect(result.email).toBe('sales.rep@brewcrate.coffee');
      expect(result.role).toBe(UserRole.SALES_REP);
      expect(mockPrisma.client.user.update).toHaveBeenCalled();
    });

    it('throws UnauthorizedException when password does not match', async () => {
      const hash = await bcrypt.hash('OtherPassword', 10);
      mockPrisma.client.user.findUnique.mockResolvedValue({
        id: 'user-uuid-1',
        email: 'test@brewcrate.coffee',
        passwordHash: hash,
        isActive: true,
      });

      await expect(
        service.validateUserCredentials({
          email: 'test@brewcrate.coffee',
          password: 'WrongPassword',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException when user account is inactive', async () => {
      mockPrisma.client.user.findUnique.mockResolvedValue({
        id: 'user-uuid-1',
        email: 'inactive@brewcrate.coffee',
        passwordHash: 'hash',
        isActive: false,
      });

      await expect(
        service.validateUserCredentials({
          email: 'inactive@brewcrate.coffee',
          password: 'Password123',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('generateTokens', () => {
    it('creates access token and stores hashed refresh token in family', async () => {
      mockPrisma.client.refreshToken.create.mockResolvedValue({});

      const user = {
        id: 'user-uuid-1',
        email: 'admin@brewcrate.coffee',
        name: 'Elena Vance',
        role: UserRole.ADMIN,
        isActive: true,
      };

      const result = await service.generateTokens(user);

      expect(result.tokens.accessToken).toBe('mock_jwt_access_token');
      expect(result.tokens.refreshToken).toBeDefined();
      expect(result.rawRefreshToken).toBeDefined();
      expect(mockPrisma.client.refreshToken.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-uuid-1',
            isRevoked: false,
          }),
        }),
      );
    });
  });

  describe('refreshTokens with Reuse Detection', () => {
    it('rotates valid refresh token in the same family', async () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 5);

      mockPrisma.client.refreshToken.findFirst.mockResolvedValue({
        id: 'rt-id-1',
        tokenHash: 'hash1',
        familyId: 'family-uuid-123',
        isRevoked: false,
        expiresAt: futureDate,
        user: {
          id: 'user-uuid-1',
          email: 'rep@brewcrate.coffee',
          name: 'Rep User',
          role: UserRole.SALES_REP,
          isActive: true,
        },
      });

      mockPrisma.client.refreshToken.update.mockResolvedValue({});
      mockPrisma.client.refreshToken.create.mockResolvedValue({});

      const result = await service.refreshTokens('sample_raw_token');

      // The old token must be revoked
      expect(mockPrisma.client.refreshToken.update).toHaveBeenCalledWith({
        where: { id: 'rt-id-1' },
        data: { isRevoked: true },
      });

      // A new token in the same family must be issued
      expect(mockPrisma.client.refreshToken.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-uuid-1',
            familyId: 'family-uuid-123',
          }),
        }),
      );

      expect(result.tokens.accessToken).toBe('mock_jwt_access_token');
    });

    it('detects refresh token reuse and immediately revokes entire token family', async () => {
      // Token is already revoked
      mockPrisma.client.refreshToken.findFirst.mockResolvedValue({
        id: 'rt-id-1',
        tokenHash: 'compromised_hash',
        familyId: 'compromised-family-999',
        isRevoked: true,
        expiresAt: new Date(Date.now() + 10000),
        user: { id: 'user-uuid-1', isActive: true },
      });

      await expect(service.refreshTokens('compromised_raw_token')).rejects.toThrow(
        UnauthorizedException,
      );

      // Must revoke the entire family!
      expect(mockPrisma.client.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { familyId: 'compromised-family-999' },
        data: { isRevoked: true },
      });
    });
  });
});
