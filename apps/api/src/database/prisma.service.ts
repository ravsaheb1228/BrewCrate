import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

export type ExtendedPrismaClient = ReturnType<typeof createExtendedPrismaClient>;

export function createExtendedPrismaClient() {
  const prisma = new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

  // Prisma Client Extension for Soft Delete Filtering
  return prisma.$extends({
    name: 'softDeleteExtension',
    query: {
      company: {
        async findMany({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
        async findFirst({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
        async count({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
      },
      contact: {
        async findMany({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
        async findFirst({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
        async count({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
      },
      lead: {
        async findMany({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
        async findFirst({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
        async count({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
      },
      deal: {
        async findMany({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
        async findFirst({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
        async count({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
      },
      product: {
        async findMany({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
        async findFirst({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
        async count({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
      },
      supplier: {
        async findMany({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
        async findFirst({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
        async count({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
      },
      quote: {
        async findMany({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
        async findFirst({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
        async count({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
      },
      invoice: {
        async findMany({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
        async findFirst({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
        async count({ args, query }) {
          args.where = { deletedAt: null, ...args.where };
          return query(args);
        },
      },
    },
  });
}

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  public client: ExtendedPrismaClient;

  constructor() {
    this.client = createExtendedPrismaClient();
  }

  async onModuleInit() {
    try {
      await (this.client as any).$connect();
      this.logger.log('Connected to PostgreSQL successfully.');
    } catch (error) {
      this.logger.error('Failed to connect to PostgreSQL', error);
      throw error;
    }
  }

  async onModuleDestroy() {
    await (this.client as any).$disconnect();
  }

  /**
   * Requirement 4: Atomic sequential number generation via UPSERT ... RETURNING.
   * Produces strictly consecutive identifiers (e.g. INV-2026-0001, QTE-2026-0001).
   */
  async getNextSequenceNumber(
    tx: any,
    prefix: 'INV' | 'QTE' | 'PO',
    year: number = new Date().getFullYear(),
  ): Promise<string> {
    const sequenceName = `${prefix}-${year}`;
    const query = `
      INSERT INTO "NumberSequence" (name, "lastNumber", "updatedAt")
      VALUES ($1, 1, NOW())
      ON CONFLICT (name)
      DO UPDATE SET "lastNumber" = "NumberSequence"."lastNumber" + 1, "updatedAt" = NOW()
      RETURNING "lastNumber";
    `;

    const result = (await tx.$queryRawUnsafe(query, sequenceName)) as Array<{ lastNumber: number }>;
    const seq = result[0].lastNumber;
    return `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
  }

  /**
   * Requirement 4: Lock products in sorted ID order to avoid database deadlocks during concurrency.
   */
  async lockProductsInOrder(tx: any, productIds: string[]) {
    if (!productIds.length) return [];
    const sortedIds = [...new Set(productIds)].sort();
    
    // Explicit SELECT ... FOR UPDATE in sorted order
    const placeholders = sortedIds.map((_, i) => `$${i + 1}`).join(', ');
    const query = `SELECT id, "quantityOnHand", "unitPrice", "costPrice", "name" FROM "Product" WHERE id IN (${placeholders}) ORDER BY id ASC FOR UPDATE;`;
    return (await tx.$queryRawUnsafe(query, ...sortedIds)) as any[];
  }
}
