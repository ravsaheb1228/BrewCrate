import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  CreateQuoteDto,
  AuthUser,
  PaginatedResponse,
  QuoteStatus,
  InvoiceStatus,
  applyOwnershipScope,
} from '@brewcrate/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class QuotesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    pagination: PaginationDto,
    user: AuthUser,
  ): Promise<PaginatedResponse<any>> {
    let where: any = {};
    where = applyOwnershipScope('Quote', user, where);

    if (pagination.search) {
      where.OR = [
        { quoteNumber: { contains: pagination.search, mode: 'insensitive' } },
        { company: { name: { contains: pagination.search, mode: 'insensitive' } } },
      ];
    }

    const [total, data] = await Promise.all([
      (this.prisma.client as any).quote.count({ where }),
      (this.prisma.client as any).quote.findMany({
        where,
        skip: pagination.skip,
        take: pagination.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          company: { select: { id: true, name: true } },
          contact: { select: { id: true, firstName: true, lastName: true } },
          deal: { select: { id: true, title: true } },
          createdBy: { select: { id: true, name: true, email: true } },
          items: {
            include: { product: { select: { id: true, sku: true, name: true } } },
          },
        },
      }),
    ]);

    return {
      data,
      meta: {
        page: pagination.page,
        limit: pagination.limit,
        total,
        totalPages: Math.ceil(total / pagination.limit),
        hasNextPage: pagination.page < Math.ceil(total / pagination.limit),
        hasPrevPage: pagination.page > 1,
      },
    };
  }

  async findOne(id: string, user: AuthUser) {
    let where: any = { id };
    where = applyOwnershipScope('Quote', user, where);

    const quote = await (this.prisma.client as any).quote.findFirst({
      where,
      include: {
        company: true,
        contact: true,
        deal: true,
        createdBy: { select: { id: true, name: true, email: true } },
        items: {
          include: { product: true },
        },
      },
    });

    if (!quote) {
      throw new NotFoundException(`Quote with ID ${id} not found`);
    }

    return quote;
  }

  async create(dto: CreateQuoteDto, user: AuthUser) {
    return (this.prisma.client as any).$transaction(async (tx: any) => {
      // 1. Generate atomic sequential quote number
      const quoteNumber = await this.prisma.getNextSequenceNumber(tx, 'QTE');

      // 2. Compute item totals with fixed discount and tax
      let subtotal = 0;
      let taxTotal = 0;
      let discountTotal = 0;

      const itemsData = dto.items.map((item) => {
        const lineGross = Number(item.quantity) * Number(item.unitPrice);
        const lineDiscount = Number(item.discount || 0);
        const lineNet = Math.max(0, lineGross - lineDiscount);
        const lineTax = lineNet * Number(item.taxRate || 0);
        const lineTotal = lineNet + lineTax;

        subtotal += lineNet;
        taxTotal += lineTax;
        discountTotal += lineDiscount;

        return {
          productId: item.productId,
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discount: lineDiscount,
          taxRate: item.taxRate || 0,
          total: lineTotal,
        };
      });

      const total = subtotal + taxTotal;

      // 3. Create Quote record
      const quote = await tx.quote.create({
        data: {
          quoteNumber,
          dealId: dto.dealId || null,
          companyId: dto.companyId,
          contactId: dto.contactId || null,
          status: QuoteStatus.DRAFT,
          validUntil: new Date(dto.validUntil),
          currency: dto.currency || 'USD',
          subtotal,
          discountTotal,
          taxTotal,
          total,
          notes: dto.notes || null,
          createdById: user.id,
          items: {
            create: itemsData,
          },
        },
        include: {
          items: true,
          company: true,
        },
      });

      // 4. Write AuditLog
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: 'CREATE',
          entityType: 'Quote',
          entityId: quote.id,
          after: quote,
        },
      });

      return quote;
    });
  }

  async convertToInvoice(id: string, user: AuthUser) {
    const quote = await this.findOne(id, user);

    return (this.prisma.client as any).$transaction(async (tx: any) => {
      // Mark quote accepted
      await tx.quote.update({
        where: { id },
        data: { status: QuoteStatus.ACCEPTED },
      });

      const dueDate = new Date();
      dueDate.setDate(dueDate.getDate() + 30); // Net 30 default

      // Create draft invoice prefilled from quote items (with price snapshots)
      const invoice = await tx.invoice.create({
        data: {
          quoteId: quote.id,
          dealId: quote.dealId,
          companyId: quote.companyId,
          contactId: quote.contactId,
          status: InvoiceStatus.DRAFT,
          dueDate,
          currency: quote.currency,
          subtotal: quote.subtotal,
          taxTotal: quote.taxTotal,
          discountTotal: quote.discountTotal,
          total: quote.total,
          amountPaid: 0,
          createdById: user.id,
          items: {
            create: quote.items.map((i: any) => ({
              productId: i.productId,
              description: i.description,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              unitCost: i.unitPrice, // Snapshot
              discount: i.discount,
              taxRate: i.taxRate,
              total: i.total,
            })),
          },
        },
        include: {
          items: true,
        },
      });

      return invoice;
    });
  }
}
