import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class AuditLogsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(options?: { entityType?: string; action?: string; limit?: number; offset?: number }) {
    const limit = options?.limit || 50;
    const offset = options?.offset || 0;

    const where: any = {};
    if (options?.entityType) {
      where.entityType = { contains: options.entityType, mode: 'insensitive' };
    }
    if (options?.action) {
      where.action = options.action;
    }

    const [total, items] = await Promise.all([
      (this.prisma.client as any).auditLog.count({ where }),
      (this.prisma.client as any).auditLog.findMany({
        where,
        take: limit,
        skip: offset,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { id: true, name: true, email: true, role: true },
          },
        },
      }),
    ]);

    return { total, limit, offset, items };
  }
}
