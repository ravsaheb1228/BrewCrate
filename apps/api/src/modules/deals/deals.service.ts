import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  CreateDealDto,
  UpdateDealDto,
  MoveDealDto,
  AuthUser,
  UserRole,
  PaginatedResponse,
  applyOwnershipScope,
} from '@brewcrate/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class DealsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    pagination: PaginationDto,
    user: AuthUser,
    stageId?: string,
  ): Promise<PaginatedResponse<any>> {
    let where: any = {};

    if (stageId) {
      where.stageId = stageId;
    }

    if (pagination.search) {
      where.OR = [
        { title: { contains: pagination.search, mode: 'insensitive' } },
      ];
    }

    where = applyOwnershipScope('Deal', user, where);

    const [total, data] = await Promise.all([
      (this.prisma.client as any).deal.count({ where }),
      (this.prisma.client as any).deal.findMany({
        where,
        skip: pagination.skip,
        take: pagination.limit,
        orderBy: [{ stage: { order: 'asc' } }, { position: 'asc' }],
        include: {
          stage: true,
          company: { select: { id: true, name: true, status: true } },
          contact: { select: { id: true, firstName: true, lastName: true, email: true } },
          owner: { select: { id: true, name: true, email: true } },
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

  async getKanban(user: AuthUser) {
    const stages = await (this.prisma.client as any).pipelineStage.findMany({
      orderBy: { order: 'asc' },
    });

    let where: any = {};
    where = applyOwnershipScope('Deal', user, where);

    const deals = await (this.prisma.client as any).deal.findMany({
      where,
      orderBy: { position: 'asc' },
      include: {
        company: { select: { id: true, name: true } },
        contact: { select: { id: true, firstName: true, lastName: true } },
        owner: { select: { id: true, name: true } },
      },
    });

    let totalPipelineValue = 0;

    const stagesWithDeals = stages.map((stage: any) => {
      const stageDeals = deals.filter((d: any) => d.stageId === stage.id);
      const stageValue = stageDeals.reduce(
        (sum: number, d: any) => sum + Number(d.value || 0),
        0,
      );
      totalPipelineValue += stageValue;

      return {
        ...stage,
        deals: stageDeals,
        totalValue: stageValue,
        dealCount: stageDeals.length,
      };
    });

    return {
      stages: stagesWithDeals,
      totalPipelineValue,
      totalDeals: deals.length,
    };
  }

  async findOne(id: string, user: AuthUser) {
    const deal = await (this.prisma.client as any).deal.findUnique({
      where: { id },
      include: {
        stage: true,
        company: true,
        contact: true,
        owner: { select: { id: true, name: true, email: true } },
        activities: { orderBy: { occurredAt: 'desc' } },
        tasks: { orderBy: { dueDate: 'asc' } },
        quotes: { orderBy: { createdAt: 'desc' } },
        invoices: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (!deal) {
      throw new NotFoundException(`Deal with ID ${id} not found`);
    }

    if (user.role === UserRole.SALES_REP && deal.ownerId !== user.id) {
      throw new ForbiddenException('Access denied: You do not own this deal');
    }

    return deal;
  }

  async create(dto: CreateDealDto, user: AuthUser) {
    const ownerId =
      user.role === UserRole.ADMIN || user.role === UserRole.SALES_MANAGER
        ? dto.ownerId || user.id
        : user.id;

    // Verify stage exists
    const stage = await (this.prisma.client as any).pipelineStage.findUnique({
      where: { id: dto.stageId },
    });
    if (!stage) {
      throw new BadRequestException('Target pipeline stage does not exist');
    }

    // Calculate position: default to 1000.0 or max(position) + 1000.0
    let position = dto.position;
    if (position === undefined || position === null) {
      const highestPos = await (this.prisma.client as any).deal.findFirst({
        where: { stageId: dto.stageId, deletedAt: null },
        orderBy: { position: 'desc' },
        select: { position: true },
      });
      position = highestPos ? highestPos.position + 1000.0 : 1000.0;
    }

    return (this.prisma.client as any).$transaction(async (tx: any) => {
      const deal = await tx.deal.create({
        data: {
          title: dto.title,
          value: dto.value ?? 0,
          currency: dto.currency || 'USD',
          expectedCloseDate: dto.expectedCloseDate ? new Date(dto.expectedCloseDate) : null,
          stageId: dto.stageId,
          companyId: dto.companyId,
          contactId: dto.contactId || null,
          ownerId,
          position,
          version: 1,
        },
        include: {
          stage: true,
          company: true,
          contact: true,
          owner: { select: { id: true, name: true, email: true } },
        },
      });

      // Write initial Activity
      await tx.activity.create({
        data: {
          type: 'NOTE',
          subject: `Deal created: ${deal.title}`,
          body: `Created in pipeline stage "${stage.name}" with value $${deal.value}.`,
          dealId: deal.id,
          companyId: deal.companyId,
          contactId: deal.contactId,
          createdById: user.id,
        },
      });

      // Write AuditLog
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: 'CREATE',
          entityType: 'Deal',
          entityId: deal.id,
          after: deal,
        },
      });

      return deal;
    });
  }

  async update(id: string, dto: UpdateDealDto, user: AuthUser) {
    const existing = await this.findOne(id, user);

    // Optimistic Concurrency check
    if (dto.version !== undefined && dto.version !== existing.version) {
      throw new ConflictException(
        `Optimistic locking conflict: Deal version mismatch (current: ${existing.version}, provided: ${dto.version}). Reload deal data.`,
      );
    }

    const updateData: any = { ...dto };
    delete updateData.version;
    if (user.role === UserRole.SALES_REP) {
      delete updateData.ownerId; // Reps cannot reassign
    }

    if (updateData.expectedCloseDate) {
      updateData.expectedCloseDate = new Date(updateData.expectedCloseDate);
    }

    return (this.prisma.client as any).$transaction(async (tx: any) => {
      const updated = await tx.deal.update({
        where: { id },
        data: {
          ...updateData,
          version: existing.version + 1,
        },
        include: {
          stage: true,
          company: true,
          contact: true,
          owner: { select: { id: true, name: true, email: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: 'UPDATE',
          entityType: 'Deal',
          entityId: id,
          before: existing,
          after: updated,
        },
      });

      return updated;
    });
  }

  /**
   * Requirement 7: Deal Kanban stage movement & Business Rules:
   * - Optimistic concurrency validation via `version`
   * - Won stage: sets `closedAt = now()`, `lostReason = null`, prompts quote/invoice
   * - Lost stage: requires `lostReason` (400 if omitted), sets `closedAt = now()`
   * - Leaving Won/Lost: clears both `closedAt = null` and `lostReason = null`
   * - Fractional index position assignment
   * - Records an Activity Note and an AuditLog entry
   */
  async moveStage(id: string, dto: MoveDealDto, user: AuthUser) {
    const deal = await this.findOne(id, user);

    // 1. Optimistic Concurrency Check
    if (deal.version !== dto.version) {
      throw new ConflictException(
        `Optimistic locking conflict: Deal version mismatch (current: ${deal.version}, provided: ${dto.version}). Please reload Kanban board.`,
      );
    }

    // 2. Fetch target stage
    const targetStage = await (this.prisma.client as any).pipelineStage.findUnique({
      where: { id: dto.stageId },
    });
    if (!targetStage) {
      throw new NotFoundException(`Target pipeline stage ${dto.stageId} not found`);
    }

    let closedAt = deal.closedAt;
    let lostReason = deal.lostReason;
    let promptAction: string | null = null;
    let promptMessage: string | null = null;

    // 3. Stage transition business rules
    if (targetStage.isWon) {
      closedAt = new Date();
      lostReason = null;
      promptAction = 'CREATE_INVOICE_OR_QUOTE';
      promptMessage = `Deal "${deal.title}" marked as WON! Proceed to generate a Quote or Invoice.`;
    } else if (targetStage.isLost) {
      if (!dto.lostReason || dto.lostReason.trim() === '') {
        throw new BadRequestException('lostReason is required when moving a deal to a lost stage');
      }
      closedAt = new Date();
      lostReason = dto.lostReason.trim();
    } else {
      // Normal open stage or moving out of Won/Lost: reset both!
      closedAt = null;
      lostReason = null;
    }

    // 4. Fractional index position
    let newPosition = dto.position;
    if (newPosition === undefined || newPosition === null) {
      const highestPos = await (this.prisma.client as any).deal.findFirst({
        where: { stageId: dto.stageId, deletedAt: null },
        orderBy: { position: 'desc' },
        select: { position: true },
      });
      newPosition = highestPos ? highestPos.position + 1000.0 : 1000.0;
    }

    // 5. Execute stage update in transaction with Activity + AuditLog
    return (this.prisma.client as any).$transaction(async (tx: any) => {
      const updatedDeal = await tx.deal.update({
        where: { id },
        data: {
          stageId: dto.stageId,
          position: newPosition,
          closedAt,
          lostReason,
          version: deal.version + 1,
        },
        include: {
          stage: true,
          company: true,
          contact: true,
          owner: { select: { id: true, name: true, email: true } },
        },
      });

      // Write Activity note for stage movement
      const previousStageName = deal.stage?.name || 'Unknown';
      const reasonDetail = lostReason ? ` (Reason: ${lostReason})` : '';
      await tx.activity.create({
        data: {
          type: 'NOTE',
          subject: `Deal stage changed: ${previousStageName} ➔ ${targetStage.name}`,
          body: `Deal moved from "${previousStageName}" to "${targetStage.name}" by ${user.name}.${reasonDetail}`,
          dealId: deal.id,
          companyId: deal.companyId,
          contactId: deal.contactId,
          createdById: user.id,
        },
      });

      // Write AuditLog
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: 'STATUS_CHANGE',
          entityType: 'Deal',
          entityId: id,
          before: {
            stageId: deal.stageId,
            position: deal.position,
            closedAt: deal.closedAt,
            lostReason: deal.lostReason,
            version: deal.version,
          },
          after: {
            stageId: updatedDeal.stageId,
            position: updatedDeal.position,
            closedAt: updatedDeal.closedAt,
            lostReason: updatedDeal.lostReason,
            version: updatedDeal.version,
          },
        },
      });

      return {
        deal: updatedDeal,
        promptAction,
        promptMessage,
      };
    });
  }

  async remove(id: string, user: AuthUser) {
    const deal = await this.findOne(id, user);

    return (this.prisma.client as any).$transaction(async (tx: any) => {
      const deleted = await tx.deal.update({
        where: { id },
        data: { deletedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: 'DELETE',
          entityType: 'Deal',
          entityId: id,
          before: deal,
        },
      });

      return deleted;
    });
  }
}
