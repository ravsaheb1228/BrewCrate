import { PrismaClient, UserRole, ProductCategory } from '@prisma/client';
import { faker } from '@faker-js/faker';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  // Requirement 8: Block the seed in production unless forced
  if (process.env.NODE_ENV === 'production' && process.env.FORCE_SEED !== 'true') {
    console.error('❌ SEED BLOCKED: Seeding is forbidden in production unless FORCE_SEED=true is explicitly set.');
    process.exit(1);
  }

  console.log('🌱 Starting BrewCrate ERP/CRM database seeding...');

  // Set fixed seed for repeatable deterministic demo data
  faker.seed(2026);

  // 1. Clean existing records in reverse dependency order
  await prisma.auditLog.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.invoiceItem.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.quoteItem.deleteMany();
  await prisma.quote.deleteMany();
  await prisma.stockMovement.deleteMany();
  await prisma.purchaseOrderItem.deleteMany();
  await prisma.purchaseOrder.deleteMany();
  await prisma.supplier.deleteMany();
  await prisma.product.deleteMany();
  await prisma.task.deleteMany();
  await prisma.activity.deleteMany();
  await prisma.lead.deleteMany();
  await prisma.deal.deleteMany();
  await prisma.contact.deleteMany();
  await prisma.company.deleteMany();
  await prisma.pipelineStage.deleteMany();
  await prisma.passwordResetToken.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();
  await prisma.numberSequence.deleteMany();

  console.log('🧹 Existing data wiped.');

  // 2. Create the 5 Core Demo Users (Password: BrewCrate2026!)
  const passwordHash = await bcrypt.hash('BrewCrate2026!', 10);

  const demoUsers = [
    {
      name: 'Elena Vance (Admin)',
      email: 'admin@brewcrate.coffee',
      role: UserRole.ADMIN,
      passwordHash,
      isActive: true,
    },
    {
      name: 'Marcus Bell (Sales Manager)',
      email: 'sales.manager@brewcrate.coffee',
      role: UserRole.SALES_MANAGER,
      passwordHash,
      isActive: true,
    },
    {
      name: 'Sophie Lin (Sales Rep)',
      email: 'sales.rep@brewcrate.coffee',
      role: UserRole.SALES_REP,
      passwordHash,
      isActive: true,
    },
    {
      name: 'Diego Morales (Inventory Mgr)',
      email: 'inventory@brewcrate.coffee',
      role: UserRole.INVENTORY_MANAGER,
      passwordHash,
      isActive: true,
    },
    {
      name: 'Amina Patel (Accountant)',
      email: 'accountant@brewcrate.coffee',
      role: UserRole.ACCOUNTANT,
      passwordHash,
      isActive: true,
    },
  ];

  const createdUsers: Record<string, any> = {};
  for (const u of demoUsers) {
    const user = await prisma.user.create({ data: u });
    createdUsers[u.role] = user;
    console.log(`👤 Created user: ${u.email} [${u.role}]`);
  }

  // 3. Pipeline Stages
  const stages = [
    { name: 'Lead In', order: 1, probability: 10, isWon: false, isLost: false },
    { name: 'Discovery & Cupping', order: 2, probability: 30, isWon: false, isLost: false },
    { name: 'Sample Tasting Sent', order: 3, probability: 50, isWon: false, isLost: false },
    { name: 'Proposal / Quote', order: 4, probability: 75, isWon: false, isLost: false },
    { name: 'Closed Won', order: 5, probability: 100, isWon: true, isLost: false },
    { name: 'Closed Lost', order: 6, probability: 0, isWon: false, isLost: true },
  ];

  for (const stage of stages) {
    await prisma.pipelineStage.create({ data: stage });
  }
  console.log('📊 Pipeline stages seeded.');

  // 4. Products (Specialty Coffee Origins & Equipment)
  const products = [
    {
      sku: 'ETH-YIRG-WASH-1KG',
      name: 'Ethiopia Yirgacheffe Washed Grade 1',
      category: ProductCategory.ROASTED,
      origin: 'Yirgacheffe, Ethiopia',
      roastLevel: 'Light',
      unitOfMeasure: 'kg',
      unitPrice: 28.5,
      costPrice: 14.0,
      taxRate: 0.05,
      reorderLevel: 25.0,
      quantityOnHand: 120.0,
    },
    {
      sku: 'COL-HUIL-SUPR-1KG',
      name: 'Colombia Huila Supremo',
      category: ProductCategory.ROASTED,
      origin: 'Huila, Colombia',
      roastLevel: 'Medium',
      unitOfMeasure: 'kg',
      unitPrice: 24.0,
      costPrice: 11.5,
      taxRate: 0.05,
      reorderLevel: 30.0,
      quantityOnHand: 85.0,
    },
    {
      sku: 'GUA-ANTI-SHB-1KG',
      name: 'Guatemala Antigua Pastoral SHB',
      category: ProductCategory.ROASTED,
      origin: 'Antigua, Guatemala',
      roastLevel: 'Medium-Dark',
      unitOfMeasure: 'kg',
      unitPrice: 26.0,
      costPrice: 12.0,
      taxRate: 0.05,
      reorderLevel: 20.0,
      quantityOnHand: 5.0, // Low stock for alerts!
    },
    {
      sku: 'KEN-NYER-AA-1KG',
      name: 'Kenya Nyeri Hill Farm AA',
      category: ProductCategory.ROASTED,
      origin: 'Nyeri, Kenya',
      roastLevel: 'Light',
      unitOfMeasure: 'kg',
      unitPrice: 32.0,
      costPrice: 16.5,
      taxRate: 0.05,
      reorderLevel: 15.0,
      quantityOnHand: 42.0,
    },
    {
      sku: 'LAMARZ-LINEA-MINI',
      name: 'La Marzocco Linea Mini Commercial Espresso Machine',
      category: ProductCategory.EQUIPMENT,
      origin: 'Florence, Italy',
      roastLevel: null,
      unitOfMeasure: 'unit',
      unitPrice: 5900.0,
      costPrice: 4200.0,
      taxRate: 0.08,
      reorderLevel: 2.0,
      quantityOnHand: 4.0,
    },
    {
      sku: 'MAHL-EK43S-BLK',
      name: 'Mahlkönig EK43 S Allround Commercial Grinder',
      category: ProductCategory.EQUIPMENT,
      origin: 'Hamburg, Germany',
      roastLevel: null,
      unitOfMeasure: 'unit',
      unitPrice: 3100.0,
      costPrice: 2200.0,
      taxRate: 0.08,
      reorderLevel: 3.0,
      quantityOnHand: 6.0,
    },
  ];

  for (const p of products) {
    const prod = await prisma.product.create({ data: p });
    // Add initial purchase stock movement
    await prisma.stockMovement.create({
      data: {
        productId: prod.id,
        type: 'PURCHASE',
        quantity: p.quantityOnHand,
        balanceAfter: p.quantityOnHand,
        referenceType: 'INITIAL_STOCK',
        note: 'Initial inventory load',
        createdById: createdUsers[UserRole.INVENTORY_MANAGER].id,
      },
    });
  }
  console.log(`☕ ${products.length} Products & initial stock movements created.`);

  // 5. Seed Initial Number Sequences
  await prisma.numberSequence.createMany({
    data: [
      { name: 'INV-2026', lastNumber: 100 },
      { name: 'QTE-2026', lastNumber: 45 },
      { name: 'PO-2026', lastNumber: 20 },
    ],
  });

  console.log('✅ Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
