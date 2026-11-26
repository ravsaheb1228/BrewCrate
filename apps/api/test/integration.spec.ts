import { Test, TestingModule } from '@nestjs/testing';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule } from '@nestjs/config';
import { UnauthorizedException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../src/database/prisma.service';
import { AuthService } from '../src/modules/auth/auth.service';
import { InvoicesService } from '../src/modules/invoices/invoices.service';
import { ProductsService } from '../src/modules/products/products.service';
import { QuotesService } from '../src/modules/quotes/quotes.service';
import { DatabaseModule } from '../src/database/database.module';
import {
  UserRole,
  ProductCategory,
  StockMovementType,
  PaymentMethod,
  InvoiceStatus,
  AuthUser,
  CreateProductDto,
  CreateInvoiceDto,
  CreateQuoteDto,
  RecordPaymentDto,
  LineItemDto,
} from '@brewcrate/shared';

describe('Integration Tests: Concurrency, Soft-Delete & Security', () => {
  let prisma: PrismaService;
  let authService: AuthService;
  let invoicesService: InvoicesService;
  let productsService: ProductsService;
  let quotesService: QuotesService;
  let testAdminUser: AuthUser;

  const makeProductDto = (overrides: Partial<CreateProductDto> = {}): CreateProductDto => ({
    sku: `SKU-${Date.now()}-${Math.random().toString(36).substring(7)}`,
    name: 'Specialty Coffee Lot',
    category: ProductCategory.GREEN_BEANS,
    unitPrice: 20,
    costPrice: 10,
    unitOfMeasure: 'kg',
    currency: 'USD',
    taxRate: 0,
    reorderLevel: 10,
    isActive: true,
    ...overrides,
  });

  const makeLineItem = (productId: string, overrides: Partial<LineItemDto> = {}): LineItemDto => ({
    productId,
    description: 'Specialty Beans',
    quantity: 1,
    unitPrice: 20,
    discount: 0,
    taxRate: 0,
    ...overrides,
  });

  const makeInvoiceDto = (companyId: string, items: LineItemDto[], overrides: Partial<CreateInvoiceDto> = {}): CreateInvoiceDto => ({
    companyId,
    dueDate: new Date(Date.now() + 86400000).toISOString(),
    currency: 'USD',
    items,
    ...overrides,
  });

  const makeQuoteDto = (companyId: string, items: LineItemDto[], overrides: Partial<CreateQuoteDto> = {}): CreateQuoteDto => ({
    companyId,
    validUntil: new Date(Date.now() + 86400000).toISOString(),
    currency: 'USD',
    items,
    ...overrides,
  });

  const makePaymentDto = (invoiceId: string, amount: number, overrides: Partial<RecordPaymentDto> = {}): RecordPaymentDto => ({
    invoiceId,
    amount,
    currency: 'USD',
    method: PaymentMethod.BANK_TRANSFER,
    ...overrides,
  });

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
      providers: [
        AuthService,
        InvoicesService,
        ProductsService,
        QuotesService,
      ],
    }).compile();

    prisma = module.get<PrismaService>(PrismaService);
    authService = module.get<AuthService>(AuthService);
    invoicesService = module.get<InvoicesService>(InvoicesService);
    productsService = module.get<ProductsService>(ProductsService);
    quotesService = module.get<QuotesService>(QuotesService);

    await prisma.onModuleInit();

    // Setup an admin user for test execution
    const u = await (prisma.client as any).user.create({
      data: {
        name: 'Integration Admin',
        email: `admin-it-${Date.now()}@brewcrate.coffee`,
        passwordHash: 'hashed_pw',
        role: UserRole.ADMIN,
      },
    });

    testAdminUser = {
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      isActive: true,
    };
  });

  afterAll(async () => {
    await prisma.onModuleDestroy();
  });

  describe('1. Concurrency: 50 Concurrent Sequence Calls (No Gaps or Duplicates)', () => {
    it('generates strictly consecutive numbers with 0 duplicates and 0 gaps under high concurrency', async () => {
      const year = 2099; // Dedicated test year
      const sequenceName = `INV-${year}`;

      await (prisma.client as any).numberSequence.deleteMany({
        where: { name: sequenceName },
      });

      const CONCURRENT_REQUESTS = 50;

      const promises = Array.from({ length: CONCURRENT_REQUESTS }, () =>
        prisma.getNextSequenceNumber(prisma.client, 'INV', year),
      );

      const results = await Promise.all(promises);

      expect(results).toHaveLength(CONCURRENT_REQUESTS);

      const uniqueResults = new Set(results);
      expect(uniqueResults.size).toBe(CONCURRENT_REQUESTS);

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

      const tasks = Array.from({ length: TOTAL_TX }, (_, i) => {
        return (prisma.client as any)
          .$transaction(async (tx: any) => {
            const num = await prisma.getNextSequenceNumber(tx, 'INV', year);
            if (i % 5 === 0) {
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

      expect(committedNumbers).toHaveLength(40);

      const uniqueCommitted = new Set(committedNumbers);
      expect(uniqueCommitted.size).toBe(40);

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
      const testUser = await (prisma.client as any).user.create({
        data: {
          name: 'Integration Test User',
          email: `test-${Date.now()}@brewcrate.coffee`,
          passwordHash: 'dummy_hash',
          role: UserRole.SALES_REP,
        },
      });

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
          deletedAt: new Date(),
        },
      });

      const foundCompanies = await (prisma.client as any).company.findMany({
        where: { ownerId: testUser.id },
      });

      const foundIds = foundCompanies.map((c: any) => c.id);
      expect(foundIds).toContain(activeCompany.id);
      expect(foundIds).not.toContain(deletedCompany.id);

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
          deletedAt: new Date(),
        },
      });

      const foundContacts = await (prisma.client as any).contact.findMany({
        where: { companyId: activeCompany.id },
      });

      const contactIds = foundContacts.map((c: any) => c.id);
      expect(contactIds).toContain(activeContact.id);
      expect(contactIds).not.toContain(deletedContact.id);

      const companyCount = await (prisma.client as any).company.count({
        where: { ownerId: testUser.id },
      });
      expect(companyCount).toBe(1);

      const companyAggregate = await (prisma.client as any).company.aggregate({
        where: { ownerId: testUser.id },
        _count: { id: true },
      });
      expect(companyAggregate._count.id).toBe(1);

      const companyGroupBy = await (prisma.client as any).company.groupBy({
        by: ['status'],
        where: { ownerId: testUser.id },
        _count: { id: true },
      });
      const statuses = companyGroupBy.map((g: any) => g.status);
      expect(statuses).toContain('ACTIVE');
      expect(statuses).not.toContain('CHURNED');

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

      const session1 = await authService.generateTokens(authUser);
      const tokenA = session1.rawRefreshToken;

      const session2 = await authService.refreshTokens(tokenA);
      const tokenB = session2.rawRefreshToken;

      expect(tokenB).toBeDefined();
      expect(tokenB).not.toBe(tokenA);

      await expect(authService.refreshTokens(tokenA)).rejects.toThrow(
        UnauthorizedException,
      );

      await expect(authService.refreshTokens(tokenB)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('4. Inventory, Invoices, Payments & Stock Ledger Guarantees', () => {
    it('concurrent invoice issue cannot oversell stock (row-level locking test)', async () => {
      // 1. Create product with strictly 10 units in stock
      const product = await productsService.create(
        makeProductDto({
          sku: `TEST-OVERSELL-${Date.now()}`,
          name: 'Limited Geisha Lot',
          unitPrice: 50,
          costPrice: 25,
        }),
        testAdminUser,
      );

      // Add 10 units to stock via initial purchase
      await productsService.adjustStock(
        {
          productId: product.id,
          type: StockMovementType.PURCHASE,
          quantity: 10,
          note: 'Initial batch',
        },
        testAdminUser,
      );

      // Create company for invoices
      const company = await (prisma.client as any).company.create({
        data: {
          name: 'Café Concurrency',
          ownerId: testAdminUser.id,
        },
      });

      // 2. Create 2 separate draft invoices, each requesting 8 units (total 16 > 10)
      const inv1 = await invoicesService.create(
        makeInvoiceDto(company.id, [
          makeLineItem(product.id, { description: 'Geisha allocation 1', quantity: 8, unitPrice: 50 }),
        ]),
        testAdminUser,
      );

      const inv2 = await invoicesService.create(
        makeInvoiceDto(company.id, [
          makeLineItem(product.id, { description: 'Geisha allocation 2', quantity: 8, unitPrice: 50 }),
        ]),
        testAdminUser,
      );

      // 3. Issue both invoices simultaneously
      const results = await Promise.allSettled([
        invoicesService.issue(inv1.id, testAdminUser),
        invoicesService.issue(inv2.id, testAdminUser),
      ]);

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');

      // Exactly ONE must succeed and exactly ONE must fail with Insufficient Stock
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);

      const failureReason = (rejected[0] as PromiseRejectedResult).reason;
      expect(failureReason.message).toMatch(/Insufficient stock/);

      // 4. Check product stock: must be 2 (10 - 8 = 2), NEVER negative
      const updatedProduct = await productsService.findOne(product.id);
      expect(Number(updatedProduct.quantityOnHand)).toBe(2);
    }, 15000);

    it('insufficient stock rolls back everything cleanly', async () => {
      const product = await productsService.create(
        makeProductDto({
          sku: `TEST-ROLLBACK-${Date.now()}`,
          name: 'Micro-lot Bourbon',
          unitPrice: 30,
          costPrice: 15,
        }),
        testAdminUser,
      );

      await productsService.adjustStock(
        {
          productId: product.id,
          type: StockMovementType.PURCHASE,
          quantity: 3,
        },
        testAdminUser,
      );

      const company = await (prisma.client as any).company.create({
        data: { name: 'Rollback Roasters', ownerId: testAdminUser.id },
      });

      const invoice = await invoicesService.create(
        makeInvoiceDto(company.id, [
          makeLineItem(product.id, { description: 'Order 10kg', quantity: 10, unitPrice: 30 }),
        ]),
        testAdminUser,
      );

      // Issue must throw BadRequestException
      await expect(invoicesService.issue(invoice.id, testAdminUser)).rejects.toThrow(
        BadRequestException,
      );

      // Verify invoice is still DRAFT with no number assigned
      const untouchedInvoice = await invoicesService.findOne(invoice.id, testAdminUser);
      expect(untouchedInvoice.status).toBe(InvoiceStatus.DRAFT);
      expect(untouchedInvoice.invoiceNumber).toBeNull();

      // Verify stock was not deducted
      const productAfter = await productsService.findOne(product.id);
      expect(Number(productAfter.quantityOnHand)).toBe(3);
    });

    it('rejects overpayments beyond outstanding invoice balance', async () => {
      const product = await productsService.create(
        makeProductDto({
          sku: `TEST-OVERPAY-${Date.now()}`,
          name: 'Decaf Colombia',
          unitPrice: 20,
          costPrice: 10,
        }),
        testAdminUser,
      );

      await productsService.adjustStock(
        {
          productId: product.id,
          type: StockMovementType.PURCHASE,
          quantity: 20,
        },
        testAdminUser,
      );

      const company = await (prisma.client as any).company.create({
        data: { name: 'Overpay Café', ownerId: testAdminUser.id },
      });

      const invoice = await invoicesService.create(
        makeInvoiceDto(company.id, [
          makeLineItem(product.id, { description: '10kg', quantity: 10, unitPrice: 20 }),
        ]),
        testAdminUser,
      );

      // Issue invoice: total = $200
      const issuedInvoice = await invoicesService.issue(invoice.id, testAdminUser);
      expect(Number(issuedInvoice.total)).toBe(200);

      // Attempt payment of $250 -> must be rejected
      await expect(
        invoicesService.recordPayment(
          makePaymentDto(issuedInvoice.id, 250, { method: PaymentMethod.BANK_TRANSFER }),
          testAdminUser,
        ),
      ).rejects.toThrow(BadRequestException);

      const checkInv = await invoicesService.findOne(issuedInvoice.id, testAdminUser);
      expect(Number(checkInv.amountPaid)).toBe(0);
      expect(checkInv.status).toBe(InvoiceStatus.SENT);
    });

    it('correctly transitions payment status (SENT -> PARTIALLY_PAID -> PAID)', async () => {
      const product = await productsService.create(
        makeProductDto({
          sku: `TEST-STATUS-PAY-${Date.now()}`,
          name: 'Ethiopia Sidamo',
          unitPrice: 25,
          costPrice: 12,
        }),
        testAdminUser,
      );

      await productsService.adjustStock(
        {
          productId: product.id,
          type: StockMovementType.PURCHASE,
          quantity: 20,
        },
        testAdminUser,
      );

      const company = await (prisma.client as any).company.create({
        data: { name: 'Status Transitions Roasters', ownerId: testAdminUser.id },
      });

      const invoice = await invoicesService.create(
        makeInvoiceDto(company.id, [
          makeLineItem(product.id, { description: '8kg', quantity: 8, unitPrice: 25 }),
        ]),
        testAdminUser,
      );

      const issued = await invoicesService.issue(invoice.id, testAdminUser);
      expect(issued.status).toBe(InvoiceStatus.SENT);
      expect(Number(issued.total)).toBe(200);

      // Partial payment: $80
      const res1 = await invoicesService.recordPayment(
        makePaymentDto(issued.id, 80, { method: PaymentMethod.BANK_TRANSFER }),
        testAdminUser,
      );
      expect(res1.invoice.status).toBe(InvoiceStatus.PARTIALLY_PAID);
      expect(Number(res1.invoice.amountPaid)).toBe(80);

      // Final payment: $120
      const res2 = await invoicesService.recordPayment(
        makePaymentDto(issued.id, 120, { method: PaymentMethod.CARD }),
        testAdminUser,
      );
      expect(res2.invoice.status).toBe(InvoiceStatus.PAID);
      expect(Number(res2.invoice.amountPaid)).toBe(200);

      // Further payment attempt on PAID invoice is rejected
      await expect(
        invoicesService.recordPayment(
          makePaymentDto(issued.id, 10, { method: PaymentMethod.CASH }),
          testAdminUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('quote -> invoice conversion creates immutable price snapshots', async () => {
      const product = await productsService.create(
        makeProductDto({
          sku: `TEST-SNAPSHOT-${Date.now()}`,
          name: 'Guatemala Antigua',
          unitPrice: 18,
          costPrice: 10,
        }),
        testAdminUser,
      );

      const company = await (prisma.client as any).company.create({
        data: { name: 'Snapshot Coffee Co', ownerId: testAdminUser.id },
      });

      // 1. Create quote at $18.00
      const quote = await quotesService.create(
        makeQuoteDto(company.id, [
          makeLineItem(product.id, { description: 'Guatemala Green Beans', quantity: 10, unitPrice: 18 }),
        ]),
        testAdminUser,
      );

      // 2. Convert quote to invoice
      const invoice = await quotesService.convertToInvoice(quote.id, testAdminUser);
      expect(invoice.items).toHaveLength(1);
      expect(Number(invoice.items[0].unitPrice)).toBe(18);

      // 3. Price change in product catalog: increase price to $35.00
      await productsService.update(
        product.id,
        { unitPrice: 35 },
        testAdminUser,
      );

      // 4. Verify existing invoice item unitPrice remains unchanged at snapshot $18.00
      const checkedInvoice = await invoicesService.findOne(invoice.id, testAdminUser);
      expect(Number(checkedInvoice.items[0].unitPrice)).toBe(18);
    });

    it('rejects manual SALE and ROAST_CONSUME adjustments', async () => {
      const product = await productsService.create(
        makeProductDto({
          sku: `TEST-REJECT-ADJUST-${Date.now()}`,
          name: 'Testing Manual Moves',
          unitPrice: 20,
          costPrice: 10,
        }),
        testAdminUser,
      );

      // Attempt manual SALE
      await expect(
        productsService.adjustStock(
          {
            productId: product.id,
            type: StockMovementType.SALE,
            quantity: -5,
          },
          testAdminUser,
        ),
      ).rejects.toThrow(BadRequestException);

      // Attempt manual ROAST_CONSUME
      await expect(
        productsService.adjustStock(
          {
            productId: product.id,
            type: StockMovementType.ROAST_CONSUME,
            quantity: -5,
          },
          testAdminUser,
        ),
      ).rejects.toThrow(BadRequestException);

      // Allowed types: PURCHASE, ADJUSTMENT, RETURN
      const purchaseRes = await productsService.adjustStock(
        {
          productId: product.id,
          type: StockMovementType.PURCHASE,
          quantity: 20,
        },
        testAdminUser,
      );
      expect(Number(purchaseRes.product.quantityOnHand)).toBe(20);

      const adjustRes = await productsService.adjustStock(
        {
          productId: product.id,
          type: StockMovementType.ADJUSTMENT,
          quantity: -2,
        },
        testAdminUser,
      );
      expect(Number(adjustRes.product.quantityOnHand)).toBe(18);

      const returnRes = await productsService.adjustStock(
        {
          productId: product.id,
          type: StockMovementType.RETURN,
          quantity: 5,
        },
        testAdminUser,
      );
      expect(Number(returnRes.product.quantityOnHand)).toBe(23);
    });

    it('voiding an invoice restores deducted stock and writes RETURN stock movements', async () => {
      const product = await productsService.create(
        makeProductDto({
          sku: `TEST-VOID-RETURN-${Date.now()}`,
          name: 'Kenya Nyeri AA',
          unitPrice: 22,
          costPrice: 12,
        }),
        testAdminUser,
      );

      // Stock = 20
      await productsService.adjustStock(
        {
          productId: product.id,
          type: StockMovementType.PURCHASE,
          quantity: 20,
        },
        testAdminUser,
      );

      const company = await (prisma.client as any).company.create({
        data: { name: 'Void Test Roasters', ownerId: testAdminUser.id },
      });

      const invoice = await invoicesService.create(
        makeInvoiceDto(company.id, [
          makeLineItem(product.id, { description: 'Kenya 6kg', quantity: 6, unitPrice: 22 }),
        ]),
        testAdminUser,
      );

      // Issue invoice -> stock becomes 14
      const issued = await invoicesService.issue(invoice.id, testAdminUser);
      const productAfterIssue = await productsService.findOne(product.id);
      expect(Number(productAfterIssue.quantityOnHand)).toBe(14);

      // Void the invoice
      const voided = await invoicesService.void(issued.id, testAdminUser);
      expect(voided.status).toBe(InvoiceStatus.VOID);

      // Stock must be restored to 20
      const productAfterVoid = await productsService.findOne(product.id);
      expect(Number(productAfterVoid.quantityOnHand)).toBe(20);

      // Verify RETURN stock movement was recorded in the immutable ledger
      const movements = await (prisma.client as any).stockMovement.findMany({
        where: { productId: product.id },
        orderBy: { createdAt: 'desc' },
      });

      const returnMovement = movements[0];
      expect(returnMovement.type).toBe(StockMovementType.RETURN);
      expect(Number(returnMovement.quantity)).toBe(6);
      expect(Number(returnMovement.balanceAfter)).toBe(20);
    });
  });
});
