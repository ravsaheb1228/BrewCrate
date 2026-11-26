import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  CreateProductDto,
  UpdateProductDto,
  AdjustStockDto,
  AuthUser,
  PaginatedResponse,
  StockMovementType,
} from '@brewcrate/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    pagination: PaginationDto,
    category?: string,
  ): Promise<PaginatedResponse<any>> {
    const where: any = { isActive: true };

    if (category && category !== 'ALL') {
      where.category = category;
    }

    if (pagination.search) {
      where.OR = [
        { name: { contains: pagination.search, mode: 'insensitive' } },
        { sku: { contains: pagination.search, mode: 'insensitive' } },
        { origin: { contains: pagination.search, mode: 'insensitive' } },
      ];
    }

    const [total, data] = await Promise.all([
      (this.prisma.client as any).product.count({ where }),
      (this.prisma.client as any).product.findMany({
        where,
        skip: pagination.skip,
        take: pagination.limit,
        orderBy: { name: 'asc' },
        include: {
          stockMovements: {
            orderBy: { createdAt: 'desc' },
            take: 3,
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

  async findOne(id: string) {
    const product = await (this.prisma.client as any).product.findUnique({
      where: { id },
      include: {
        stockMovements: {
          orderBy: { createdAt: 'desc' },
          take: 50,
          include: {
            createdBy: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });

    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    return product;
  }

  async create(dto: CreateProductDto, user: AuthUser) {
    const existingSku = await (this.prisma.client as any).product.findUnique({
      where: { sku: dto.sku },
    });
    if (existingSku) {
      throw new BadRequestException(`SKU "${dto.sku}" already exists`);
    }

    return (this.prisma.client as any).$transaction(async (tx: any) => {
      const product = await tx.product.create({
        data: {
          sku: dto.sku,
          name: dto.name,
          category: dto.category,
          origin: dto.origin || null,
          roastLevel: dto.roastLevel || null,
          unitOfMeasure: dto.unitOfMeasure || 'kg',
          unitPrice: dto.unitPrice,
          costPrice: dto.costPrice,
          currency: dto.currency || 'USD',
          taxRate: dto.taxRate ?? 0,
          reorderLevel: dto.reorderLevel ?? 10,
          quantityOnHand: 0,
          isActive: dto.isActive ?? true,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: 'CREATE',
          entityType: 'Product',
          entityId: product.id,
          after: product,
        },
      });

      return product;
    });
  }

  async update(id: string, dto: UpdateProductDto, user: AuthUser) {
    const existing = await this.findOne(id);

    return (this.prisma.client as any).$transaction(async (tx: any) => {
      const updated = await tx.product.update({
        where: { id },
        data: dto,
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: 'UPDATE',
          entityType: 'Product',
          entityId: id,
          before: existing,
          after: updated,
        },
      });

      return updated;
    });
  }

  /**
   * Requirement 3: Manual stock movements must be limited strictly to:
   * PURCHASE, ADJUSTMENT, and RETURN.
   * Other movement types (SALE, ROAST_CONSUME) are system-generated transactionally.
   */
  async adjustStock(dto: AdjustStockDto, user: AuthUser) {
    const allowedManualTypes = [
      StockMovementType.PURCHASE,
      StockMovementType.ADJUSTMENT,
      StockMovementType.RETURN,
    ];

    if (!allowedManualTypes.includes(dto.type)) {
      throw new BadRequestException(
        `Manual stock movement is restricted to [${allowedManualTypes.join(', ')}]. Sales and roasting deductions occur via system order processing.`,
      );
    }

    return (this.prisma.client as any).$transaction(async (tx: any) => {
      // Row lock product for update in sorted order
      const [lockedProduct] = (await tx.$queryRawUnsafe(
        `SELECT id, "quantityOnHand", name FROM "Product" WHERE id = $1::uuid FOR UPDATE;`,
        dto.productId,
      )) as Array<{ id: string; quantityOnHand: any; name: string }>;

      if (!lockedProduct) {
        throw new NotFoundException(`Product ${dto.productId} not found`);
      }

      const currentQty = Number(lockedProduct.quantityOnHand);
      const delta = Number(dto.quantity);
      const newBalance = currentQty + delta;

      if (newBalance < 0) {
        throw new BadRequestException(
          `Insufficient stock for "${lockedProduct.name}". Current: ${currentQty}, Requested change: ${delta}, Resulting balance cannot be negative.`,
        );
      }

      // Update cached quantityOnHand
      const updatedProduct = await tx.product.update({
        where: { id: dto.productId },
        data: { quantityOnHand: newBalance },
      });

      // Record immutable ledger entry in StockMovement
      const movement = await tx.stockMovement.create({
        data: {
          productId: dto.productId,
          type: dto.type,
          quantity: delta,
          balanceAfter: newBalance,
          note: dto.note || `Manual ${dto.type} adjustment`,
          createdById: user.id,
        },
      });

      // Write AuditLog
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: 'UPDATE',
          entityType: 'Product',
          entityId: dto.productId,
          before: { quantityOnHand: currentQty },
          after: { quantityOnHand: newBalance, movementId: movement.id },
        },
      });

      return {
        product: updatedProduct,
        movement,
      };
    });
  }
}
