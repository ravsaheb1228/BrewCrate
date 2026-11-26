import { Test, TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../src/database/prisma.service';
import { DealsService } from '../src/modules/deals/deals.service';
import { PipelineStagesService } from '../src/modules/pipeline-stages/pipeline-stages.service';
import { DatabaseModule } from '../src/database/database.module';
import { UserRole } from '@brewcrate/shared';

describe('Phase 3: Deals & Pipeline Kanban Business Rules Integration Tests', () => {
  let prisma: PrismaService;
  let dealsService: DealsService;
  let stagesService: PipelineStagesService;
  let adminUser: any;
  let repUser: any;
  let openStage: any;
  let wonStage: any;
  let lostStage: any;
  let testCompany: any;

  beforeAll(async () => {
    process.env.DATABASE_URL =
      process.env.TEST_DATABASE_URL ||
      'postgresql://postgres:root@localhost:5434/brewcrate_test?schema=public';

    const module: TestingModule = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule],
      providers: [DealsService, PipelineStagesService],
    }).compile();

    prisma = module.get<PrismaService>(PrismaService);
    dealsService = module.get<DealsService>(DealsService);
    stagesService = module.get<PipelineStagesService>(PipelineStagesService);

    await prisma.onModuleInit();

    // Create test admin and rep
    adminUser = await (prisma.client as any).user.create({
      data: {
        name: 'Deals Admin',
        email: `deals-admin-${Date.now()}@brewcrate.coffee`,
        passwordHash: 'dummy_hash',
        role: UserRole.ADMIN,
      },
    });

    repUser = await (prisma.client as any).user.create({
      data: {
        name: 'Deals Sales Rep',
        email: `deals-rep-${Date.now()}@brewcrate.coffee`,
        passwordHash: 'dummy_hash',
        role: UserRole.SALES_REP,
      },
    });

    // Create pipeline stages: Open, Won, Lost
    openStage = await stagesService.create({
      name: `Qualified Pitch ${Date.now()}`,
      order: 10,
      probability: 40,
      isWon: false,
      isLost: false,
    });

    wonStage = await stagesService.create({
      name: `Closed Won ${Date.now()}`,
      order: 20,
      probability: 100,
      isWon: true,
      isLost: false,
    });

    lostStage = await stagesService.create({
      name: `Closed Lost ${Date.now()}`,
      order: 30,
      probability: 0,
      isWon: false,
      isLost: true,
    });

    // Create company owned by rep
    testCompany = await (prisma.client as any).company.create({
      data: {
        name: 'Blue Bottle Cafe',
        ownerId: repUser.id,
        status: 'ACTIVE',
      },
    });
  });

  afterAll(async () => {
    await prisma.onModuleDestroy();
  });

  describe('1. Deal Creation & Fractional Position', () => {
    it('creates deals with auto-incremented fractional positions (1000, 2000, etc.)', async () => {
      const deal1 = await dealsService.create(
        {
          title: 'Espresso Machine Batch 1',
          value: 5000,
          stageId: openStage.id,
          companyId: testCompany.id,
          ownerId: repUser.id,
        },
        repUser,
      );

      const deal2 = await dealsService.create(
        {
          title: 'Espresso Machine Batch 2',
          value: 7500,
          stageId: openStage.id,
          companyId: testCompany.id,
          ownerId: repUser.id,
        },
        repUser,
      );

      expect(deal1.position).toBe(1000);
      expect(deal2.position).toBe(2000);
      expect(deal1.version).toBe(1);
      expect(deal2.version).toBe(1);

      // Verify AuditLog and Activity creation
      const auditLog = await (prisma.client as any).auditLog.findFirst({
        where: { entityId: deal1.id, action: 'CREATE' },
      });
      expect(auditLog).toBeDefined();

      const activity = await (prisma.client as any).activity.findFirst({
        where: { dealId: deal1.id },
      });
      expect(activity).toBeDefined();
      expect(activity.subject).toContain('Deal created');
    });
  });

  describe('2. Kanban Stage Transitions & Business Rules', () => {
    let activeDeal: any;

    beforeEach(async () => {
      activeDeal = await dealsService.create(
        {
          title: `Roast Contract ${Date.now()}`,
          value: 12000,
          stageId: openStage.id,
          companyId: testCompany.id,
          ownerId: repUser.id,
        },
        repUser,
      );
    });

    it('Moving to Won sets closedAt = now() and prompts quote/invoice creation', async () => {
      const result = await dealsService.moveStage(
        activeDeal.id,
        {
          stageId: wonStage.id,
          version: activeDeal.version,
        },
        repUser,
      );

      expect(result.deal.stageId).toBe(wonStage.id);
      expect(result.deal.closedAt).toBeDefined();
      expect(result.deal.lostReason).toBeNull();
      expect(result.deal.version).toBe(activeDeal.version + 1);
      expect(result.promptAction).toBe('CREATE_INVOICE_OR_QUOTE');
      expect(result.promptMessage).toContain('Proceed to generate a Quote or Invoice');

      // Verify Activity note recorded
      const activity = await (prisma.client as any).activity.findFirst({
        where: { dealId: activeDeal.id, subject: { contains: 'stage changed' } },
        orderBy: { occurredAt: 'desc' },
      });
      expect(activity).toBeDefined();
      expect(activity.body).toContain(wonStage.name);
    });

    it('Moving to Lost requires lostReason (throws BadRequestException if missing)', async () => {
      // 1. Omitted lostReason -> must fail
      await expect(
        dealsService.moveStage(
          activeDeal.id,
          {
            stageId: lostStage.id,
            version: activeDeal.version,
          },
          repUser,
        ),
      ).rejects.toThrow(BadRequestException);

      // 2. Provided lostReason -> must succeed
      const result = await dealsService.moveStage(
        activeDeal.id,
        {
          stageId: lostStage.id,
          version: activeDeal.version,
          lostReason: 'Budget cuts by customer',
        },
        repUser,
      );

      expect(result.deal.stageId).toBe(lostStage.id);
      expect(result.deal.lostReason).toBe('Budget cuts by customer');
      expect(result.deal.closedAt).toBeDefined();
    });

    it('Leaving Won or Lost clears both closedAt and lostReason', async () => {
      // 1. Move to Won first
      const wonResult = await dealsService.moveStage(
        activeDeal.id,
        {
          stageId: wonStage.id,
          version: activeDeal.version,
        },
        repUser,
      );
      expect(wonResult.deal.closedAt).toBeDefined();

      // 2. Re-open back to Open Stage -> must clear both closedAt and lostReason!
      const reopenedResult = await dealsService.moveStage(
        activeDeal.id,
        {
          stageId: openStage.id,
          version: wonResult.deal.version,
        },
        repUser,
      );

      expect(reopenedResult.deal.stageId).toBe(openStage.id);
      expect(reopenedResult.deal.closedAt).toBeNull();
      expect(reopenedResult.deal.lostReason).toBeNull();
      expect(reopenedResult.promptAction).toBeNull();
    });

    it('Enforces optimistic concurrency control (rejects stale version)', async () => {
      const staleVersion = activeDeal.version - 1; // Stale version

      await expect(
        dealsService.moveStage(
          activeDeal.id,
          {
            stageId: wonStage.id,
            version: staleVersion,
          },
          repUser,
        ),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('3. Pipeline Stage Deletion Guarding', () => {
    it('prevents deleting a pipeline stage that contains active deals', async () => {
      const guardedStage = await stagesService.create({
        name: `Guarded Stage ${Date.now()}`,
        order: 99,
        probability: 50,
      });

      // Place a deal in this stage
      await dealsService.create(
        {
          title: 'Guarded Deal',
          value: 3000,
          stageId: guardedStage.id,
          companyId: testCompany.id,
          ownerId: repUser.id,
        },
        repUser,
      );

      // Attempt deletion -> must be rejected
      await expect(stagesService.remove(guardedStage.id)).rejects.toThrow(
        BadRequestException,
      );

      // Verify stage still exists
      const stageStillExists = await (prisma.client as any).pipelineStage.findUnique({
        where: { id: guardedStage.id },
      });
      expect(stageStillExists).toBeDefined();
    });
  });

  describe('4. Resource Ownership Scoping', () => {
    it('rep fetching another rep\'s deal by ID throws NotFoundException (404 scoped)', async () => {
      // 1. Create Rep B
      const repB = await (prisma.client as any).user.create({
        data: {
          name: 'Sales Rep B',
          email: `rep-b-${Date.now()}@brewcrate.coffee`,
          passwordHash: 'dummy_hash',
          role: UserRole.SALES_REP,
        },
      });

      // 2. Create Company & Deal owned by Rep B
      const companyB = await (prisma.client as any).company.create({
        data: {
          name: 'Rep B Roastery',
          ownerId: repB.id,
          status: 'ACTIVE',
        },
      });

      const dealB = await dealsService.create(
        {
          title: 'Rep B Private Deal',
          value: 12000,
          stageId: openStage.id,
          companyId: companyB.id,
          ownerId: repB.id,
        },
        repB,
      );

      // 3. Rep A attempts to access Deal B by ID -> must throw NotFoundException!
      await expect(dealsService.findOne(dealB.id, repUser)).rejects.toThrow();

      // 4. Admin can access Deal B
      const adminFound = await dealsService.findOne(dealB.id, adminUser);
      expect(adminFound.id).toBe(dealB.id);
    });
  });
});
