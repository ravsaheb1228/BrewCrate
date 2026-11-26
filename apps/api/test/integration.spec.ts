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

    it('remains strictly gapless under concurrent transactions with 20% rollbacks', async () => {
      const year = 2098; // Dedicated test year
      const sequenceName = `INV-${year}`;

      await (prisma.client as any).numberSequence.deleteMany({
        where: { name: sequenceName },
      });

      const TOTAL_TX = 50;
      const committedNumbers: string[] = [];

      // Launch 50 concurrent transactions where exactly 10 (20%) intentionally roll back
      const tasks = Array.from({ length: TOTAL_TX }, (_, i) => {
        return (prisma.client as any)
          .$transaction(async (tx: any) => {
            const num = await prisma.getNextSequenceNumber(tx, 'INV', year);
            if (i % 5 === 0) {
              // Roll back 20% (every 5th worker: 0, 5, 10, ... 45 = 10 transactions)
              throw new Error(`Intentional Rollback for worker ${i}`);
            }
            return num;
          })
          .then(
            (num: string) => {
              committedNumbers.push(num);
            },
            (err: any) => {
              expect(err.message).toContain('Intentional Rollback');
            },
          );
      });

      await Promise.all(tasks);

      // Exactly 40 committed transactions
      expect(committedNumbers).toHaveLength(40);

      // Assert zero duplicates
      const uniqueCommitted = new Set(committedNumbers);
      expect(uniqueCommitted.size).toBe(40);

      // Assert strictly consecutive gapless numbers 1..40
      const parsedSeq = committedNumbers
        .map((n) => parseInt(n.split('-')[2], 10))
        .sort((a, b) => a - b);

      expect(parsedSeq[0]).toBe(1);
      expect(parsedSeq[parsedSeq.length - 1]).toBe(40);

      for (let i = 0; i < 40; i++) {
        expect(parsedSeq[i]).toBe(i + 1);
      }
    }, 25000);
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

      // 5. Verify count omits soft-deleted records
      const companyCount = await (prisma.client as any).company.count({
        where: { ownerId: testUser.id },
      });
      expect(companyCount).toBe(1);

      // 6. Verify aggregate omits soft-deleted records
      const companyAggregate = await (prisma.client as any).company.aggregate({
        where: { ownerId: testUser.id },
        _count: { id: true },
      });
      expect(companyAggregate._count.id).toBe(1);

      // 7. Verify groupBy omits soft-deleted records
      const companyGroupBy = await (prisma.client as any).company.groupBy({
        by: ['status'],
        where: { ownerId: testUser.id },
        _count: { id: true },
      });
      const statuses = companyGroupBy.map((g: any) => g.status);
      expect(statuses).toContain('ACTIVE');
      expect(statuses).not.toContain('CHURNED');

      // 8. Verify delete -> update is rejected
      await expect(
        (prisma.client as any).company.update({
          where: { id: deletedCompany.id },
          data: { name: 'Attempted Update On Deleted Company' },
        }),
      ).rejects.toThrow();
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
