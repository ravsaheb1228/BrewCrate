import { Test, TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../src/database/prisma.service';
import { LeadsService } from '../src/modules/leads/leads.service';
import { DatabaseModule } from '../src/database/database.module';
import { UserRole, LeadStatus } from '@brewcrate/shared';

describe('Lead Conversion Transaction & Rollback Integration Tests', () => {
  let prisma: PrismaService;
  let leadsService: LeadsService;
  let testUser: any;
  let firstStage: any;

  beforeAll(async () => {
    process.env.DATABASE_URL =
      process.env.TEST_DATABASE_URL ||
      'postgresql://postgres:root@localhost:5434/brewcrate_test?schema=public';

    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        DatabaseModule,
      ],
      providers: [LeadsService],
    }).compile();

    prisma = module.get<PrismaService>(PrismaService);
    leadsService = module.get<LeadsService>(LeadsService);

    await prisma.onModuleInit();

    // Ensure at least one test user exists
    testUser = await (prisma.client as any).user.create({
      data: {
        name: 'Lead Conversion Tester',
        email: `tester-${Date.now()}@brewcrate.coffee`,
        passwordHash: 'dummy_hash',
        role: UserRole.SALES_REP,
      },
    });

    // Ensure pipeline stage 1 exists
    firstStage = await (prisma.client as any).pipelineStage.findFirst({
      orderBy: { order: 'asc' },
    });
    if (!firstStage) {
      firstStage = await (prisma.client as any).pipelineStage.create({
        data: { name: 'Lead In', order: 1, probability: 10 },
      });
    }
  });

  afterAll(async () => {
    await prisma.onModuleDestroy();
  });

  it('Happy Path: Converts lead to Company + Contact + Deal in stage 1 in a single transaction', async () => {
    // 1. Create a fresh Lead
    const lead = await (prisma.client as any).lead.create({
      data: {
        title: 'Artisan Espresso Bar Lead',
        source: 'WEBSITE',
        status: LeadStatus.NEW,
        ownerId: testUser.id,
      },
    });

    // 2. Convert Lead
    const conversionResult = await leadsService.convertLead(
      lead.id,
      {
        companyName: 'Artisan Espresso Bar LLC',
        contactFirstName: 'Marco',
        contactLastName: 'Barista',
        contactEmail: `marco-${Date.now()}@artisancoffee.com`,
        dealTitle: 'Quarterly Roast Subscription',
        dealValue: 12000,
      },
      testUser,
    );

    expect(conversionResult.lead.status).toBe(LeadStatus.CONVERTED);
    expect(conversionResult.deal).toBeDefined();
    expect(conversionResult.deal.value.toString()).toBe('12000');
    expect(conversionResult.deal.stageId).toBe(firstStage.id);

    // Verify relations in DB
    const persistedCompany = await (prisma.client as any).company.findUnique({
      where: { id: conversionResult.companyId },
    });
    expect(persistedCompany.name).toBe('Artisan Espresso Bar LLC');

    const persistedDeal = await (prisma.client as any).deal.findUnique({
      where: { id: conversionResult.deal.id },
    });
    expect(persistedDeal.title).toBe('Quarterly Roast Subscription');
    expect(persistedDeal.ownerId).toBe(testUser.id);
  });

  it('Rollback Test: If deal creation fails mid-transaction, Company, Contact, and Deal are rolled back completely', async () => {
    // 1. Create a fresh Lead
    const lead = await (prisma.client as any).lead.create({
      data: {
        title: 'Rollback Candidate Café',
        source: 'COLD_CALL',
        status: LeadStatus.NEW,
        ownerId: testUser.id,
      },
    });

    const uniqueCompanyName = `Rollback Test Co ${Date.now()}`;
    const uniqueContactEmail = `rollback-${Date.now()}@test.coffee`;

    // 2. Attempt conversion with a non-existent invalid stageId UUID to trigger DB constraint failure
    const invalidStageId = '00000000-0000-0000-0000-000000000000';

    await expect(
      leadsService.convertLead(
        lead.id,
        {
          companyName: uniqueCompanyName,
          contactFirstName: 'Fail',
          contactLastName: 'Test',
          contactEmail: uniqueContactEmail,
          dealTitle: 'Should Not Exist Deal',
          dealValue: 5000,
          stageId: invalidStageId, // Will trigger Foreign Key Constraint failure!
        },
        testUser,
      ),
    ).rejects.toThrow();

    // 3. Verify that EVERYTHING rolled back cleanly!
    // A. Company must NOT exist
    const companyAfterRollback = await (prisma.client as any).company.findFirst({
      where: { name: uniqueCompanyName },
    });
    expect(companyAfterRollback).toBeNull();

    // B. Contact must NOT exist
    const contactAfterRollback = await (prisma.client as any).contact.findFirst({
      where: { email: uniqueContactEmail },
    });
    expect(contactAfterRollback).toBeNull();

    // C. Lead must remain NEW and unconverted
    const leadAfterRollback = await (prisma.client as any).lead.findUnique({
      where: { id: lead.id },
    });
    expect(leadAfterRollback.status).toBe(LeadStatus.NEW);
    expect(leadAfterRollback.convertedDealId).toBeNull();
  });

  it('Injected Failure Test: Failure injected AFTER company+contact creation rolls back both', async () => {
    // 1. Create a fresh Lead
    const lead = await (prisma.client as any).lead.create({
      data: {
        title: 'Post-Contact Rollback Café',
        source: 'WEBSITE',
        status: LeadStatus.NEW,
        ownerId: testUser.id,
      },
    });

    const uniqueCompanyName = `Injected Fail Co ${Date.now()}`;
    const uniqueContactEmail = `injected-${Date.now()}@test.coffee`;

    // 2. Trigger conversion with _failAfterContact flag
    await expect(
      leadsService.convertLead(
        lead.id,
        {
          companyName: uniqueCompanyName,
          contactFirstName: 'Injected',
          contactLastName: 'Fail',
          contactEmail: uniqueContactEmail,
          dealTitle: 'Should Rollback Deal',
          dealValue: 9000,
          _failAfterContact: true,
        } as any,
        testUser,
      ),
    ).rejects.toThrow('Injected failure after company and contact creation');

    // 3. Verify company, contact, and lead were rolled back completely
    const company = await (prisma.client as any).company.findFirst({
      where: { name: uniqueCompanyName },
    });
    expect(company).toBeNull();

    const contact = await (prisma.client as any).contact.findFirst({
      where: { email: uniqueContactEmail },
    });
    expect(contact).toBeNull();

    const untouchedLead = await (prisma.client as any).lead.findUnique({
      where: { id: lead.id },
    });
    expect(untouchedLead.status).toBe(LeadStatus.NEW);
    expect(untouchedLead.convertedDealId).toBeNull();
  });

  it('Concurrency Test: Concurrent double-convert yields exactly one deal and one failure', async () => {
    // 1. Create a fresh Lead
    const lead = await (prisma.client as any).lead.create({
      data: {
        title: 'Double Convert Target Café',
        source: 'REFERRAL',
        status: LeadStatus.NEW,
        ownerId: testUser.id,
      },
    });

    const conversionPayload = {
      companyName: `Double Convert Roastery ${Date.now()}`,
      contactFirstName: 'Race',
      contactLastName: 'Condition',
      contactEmail: `race-${Date.now()}@roast.coffee`,
      dealTitle: 'Race Condition Single Deal',
      dealValue: 15000,
    };

    // 2. Fire two conversion attempts concurrently
    const [res1, res2] = await Promise.allSettled([
      leadsService.convertLead(lead.id, conversionPayload, testUser),
      leadsService.convertLead(lead.id, conversionPayload, testUser),
    ]);

    // 3. Exactly one must succeed (fulfilled) and one must fail (rejected)
    const fulfilled = [res1, res2].filter((r) => r.status === 'fulfilled');
    const rejected = [res1, res2].filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    // The rejected request must be a BadRequestException
    const rejectedReason: any = (rejected[0] as PromiseRejectedResult).reason;
    expect(rejectedReason).toBeInstanceOf(BadRequestException);
    expect(rejectedReason.message).toBe('Lead has already been converted');

    // 4. Verify in DB: Exactly ONE deal was created from this lead
    const createdDeals = await (prisma.client as any).deal.findMany({
      where: {
        convertedFromLead: { id: lead.id },
      },
    });
    expect(createdDeals).toHaveLength(1);
    expect(createdDeals[0].title).toBe('Race Condition Single Deal');

    // Lead points to that single deal
    const finalLead = await (prisma.client as any).lead.findUnique({
      where: { id: lead.id },
    });
    expect(finalLead.status).toBe(LeadStatus.CONVERTED);
    expect(finalLead.convertedDealId).toBe(createdDeals[0].id);
  });
});
