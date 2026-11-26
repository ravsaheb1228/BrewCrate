import { Test, TestingModule } from '@nestjs/testing';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule } from '@nestjs/config';
import { UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../src/database/prisma.service';
import { AuthService } from '../src/modules/auth/auth.service';
import { DatabaseModule } from '../src/database/database.module';
import { UserRole } from '@brewcrate/shared';

describe('Integration Tests: Concurrency, Soft-Delete & Security', () => {
  let prisma: PrismaService;
  let authService: AuthService;

  beforeAll(async () => {
    // Connect directly to PostgreSQL 16 test database
    process.env.DATABASE_URL =
      process.env.TEST_DATABASE_URL ||
      'postgresql://postgres:root@localhost:5434/brewcrate_test?schema=public';

    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        JwtModule.register({
          secret: 'test_jwt_access_secret_min_32_characters_long_brewcrate',
          signOptions: { expiresIn: '15m' },
        }),
        DatabaseModule,
      ],
      providers: [AuthService],
    }).compile();

    prisma = module.get<PrismaService>(PrismaService);
    authService = module.get<AuthService>(AuthService);

    await prisma.onModuleInit();
  });

  afterAll(async () => {
    await prisma.onModuleDestroy();
  });

  describe('1. Concurrency: 50 Concurrent Sequence Calls (No Gaps or Duplicates)', () => {
    it('generates strictly consecutive numbers with 0 duplicates and 0 gaps under high concurrency', async () => {
      const year = 2099; // Dedicated test year
      const sequenceName = `INV-${year}`;

      // Reset sequence for test
      await (prisma.client as any).numberSequence.deleteMany({
        where: { name: sequenceName },
      });

      const CONCURRENT_REQUESTS = 50;

      // Launch 50 simultaneous concurrent sequence requests
      const promises = Array.from({ length: CONCURRENT_REQUESTS }, () =>
        prisma.getNextSequenceNumber(prisma.client, 'INV', year),
      );

      const results = await Promise.all(promises);

      // 1. Assert exactly 50 numbers were generated
      expect(results).toHaveLength(CONCURRENT_REQUESTS);

      // 2. Assert zero duplicate numbers were generated
      const uniqueResults = new Set(results);
      expect(uniqueResults.size).toBe(CONCURRENT_REQUESTS);

      // 3. Extract integer sequences and verify zero gaps
      const sequenceNumbers = results
        .map((num) => parseInt(num.split('-')[2], 10))
        .sort((a, b) => a - b);

      expect(sequenceNumbers[0]).toBe(1);
      expect(sequenceNumbers[sequenceNumbers.length - 1]).toBe(CONCURRENT_REQUESTS);

      for (let i = 0; i < sequenceNumbers.length; i++) {
        expect(sequenceNumbers[i]).toBe(i + 1);
      }
    }, 15000);
  });

  describe('2. Soft-Delete with Nested Relations', () => {
    it('transparently filters out soft-deleted companies and contacts from queries', async () => {
      // 1. Create a test owner
      const testUser = await (prisma.client as any).user.create({
        data: {
          name: 'Integration Test User',
          email: `test-${Date.now()}@brewcrate.coffee`,
          passwordHash: 'dummy_hash',
          role: UserRole.SALES_REP,
        },
      });

      // 2. Create an active company and a soft-deleted company
      const activeCompany = await (prisma.client as any).company.create({
        data: {
          name: 'Active Coffee Roasters',
          ownerId: testUser.id,
          status: 'ACTIVE',
        },
      });

      const deletedCompany = await (prisma.client as any).company.create({
        data: {
          name: 'Archived Espresso Bar',
          ownerId: testUser.id,
          status: 'CHURNED',
          deletedAt: new Date(), // Soft-deleted
        },
      });

      // 3. Query via extended Prisma client
      const foundCompanies = await (prisma.client as any).company.findMany({
        where: { ownerId: testUser.id },
      });

      const foundIds = foundCompanies.map((c: any) => c.id);
      expect(foundIds).toContain(activeCompany.id);
      expect(foundIds).not.toContain(deletedCompany.id); // Must be omitted!

      // 4. Verify contact creation under active company
      const activeContact = await (prisma.client as any).contact.create({
        data: {
          firstName: 'John',
          lastName: 'Barista',
          email: `john-${Date.now()}@example.com`,
          companyId: activeCompany.id,
        },
      });

      const deletedContact = await (prisma.client as any).contact.create({
        data: {
          firstName: 'Jane',
          lastName: 'Retired',
          email: `jane-${Date.now()}@example.com`,
          companyId: activeCompany.id,
          deletedAt: new Date(), // Soft-deleted
        },
      });

      const foundContacts = await (prisma.client as any).contact.findMany({
        where: { companyId: activeCompany.id },
      });

      const contactIds = foundContacts.map((c: any) => c.id);
      expect(contactIds).toContain(activeContact.id);
      expect(contactIds).not.toContain(deletedContact.id); // Soft-deleted contact omitted!
    });
  });

  describe('3. Security: Refresh Token Reuse Detection & Family Revocation', () => {
    it('detects replayed refresh token and revokes the entire token family', async () => {
      // Create user
      const user = await (prisma.client as any).user.create({
        data: {
          name: 'Security Test User',
          email: `sec-${Date.now()}@brewcrate.coffee`,
          passwordHash: 'dummy_hash',
          role: UserRole.SALES_REP,
        },
      });

      const authUser = {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        isActive: user.isActive,
      };

      // 1. Initial Login: Generates Token A (family X)
      const session1 = await authService.generateTokens(authUser);
      const tokenA = session1.rawRefreshToken;

      // 2. Legitimate Refresh: User rotates Token A -> receives Token B (family X)
      const session2 = await authService.refreshTokens(tokenA);
      const tokenB = session2.rawRefreshToken;

      expect(tokenB).toBeDefined();
      expect(tokenB).not.toBe(tokenA);

      // 3. Attack Simulation: An adversary tries to replay the old/revoked Token A!
      await expect(authService.refreshTokens(tokenA)).rejects.toThrow(
        UnauthorizedException,
      );

      // 4. Compromise Revocation Verification:
      // The legitimate user now tries to use Token B. Since the entire family was revoked upon reuse of A,
      // Token B must also be rejected!
      await expect(authService.refreshTokens(tokenB)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });
});
