import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  CreateLeadDto,
  UpdateLeadDto,
  ConvertLeadDto,
  PaginatedResponse,
  applyOwnershipScope,
  AuthUser,
  UserRole,
  LeadStatus,
} from '@brewcrate/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class LeadsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(pagination: PaginationDto, user: AuthUser): Promise<PaginatedResponse<any>> {
    let where: any = {};

    if (pagination.search) {
      where.OR = [
        { title: { contains: pagination.search, mode: 'insensitive' } },
      ];
    }

    where = applyOwnershipScope('Lead', user, where);

    const [total, data] = await Promise.all([
      (this.prisma.client as any).lead.count({ where }),
      (this.prisma.client as any).lead.findMany({
        where,
        skip: pagination.skip,
        take: pagination.limit,
        orderBy: { [pagination.sortBy || 'createdAt']: pagination.sortOrder || 'desc' },
        include: {
          owner: { select: { id: true, name: true, email: true } },
          company: { select: { id: true, name: true } },
          contact: { select: { id: true, firstName: true, lastName: true, email: true } },
          convertedDeal: { select: { id: true, title: true, value: true } },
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
        hasNextPage: pagination.page * pagination.limit < total,
        hasPrevPage: pagination.page > 1,
      },
    };
  }

  async findOne(id: string, user: AuthUser) {
    const lead = await (this.prisma.client as any).lead.findUnique({
      where: { id },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        company: true,
        contact: true,
        convertedDeal: true,
        activities: { orderBy: { occurredAt: 'desc' } },
        tasks: { orderBy: { dueDate: 'asc' } },
      },
    });

    if (!lead) throw new NotFoundException(`Lead with ID ${id} not found`);

    if (user.role === UserRole.SALES_REP && lead.ownerId !== user.id) {
      throw new ForbiddenException('Access denied: You do not own this lead');
    }

    return lead;
  }

  async create(dto: CreateLeadDto, user: AuthUser) {
    const ownerId =
      user.role === UserRole.ADMIN || user.role === UserRole.SALES_MANAGER
        ? dto.ownerId || user.id
        : user.id;

    return (this.prisma.client as any).lead.create({
      data: {
        title: dto.title,
        source: dto.source || 'WEBSITE',
        status: dto.status || 'NEW',
        score: dto.score || 0,
        contactId: dto.contactId || null,
        companyId: dto.companyId || null,
        ownerId,
      },
      include: {
        owner: { select: { id: true, name: true } },
      },
    });
  }

  async update(id: string, dto: UpdateLeadDto, user: AuthUser) {
    await this.findOne(id, user);

    const updateData: any = { ...dto };
    if (user.role === UserRole.SALES_REP) {
      delete updateData.ownerId; // Reps cannot reassign ownership
    }

    return (this.prisma.client as any).lead.update({
      where: { id },
      data: updateData,
    });
  }

  /**
   * Key Business Rule 1: Converting a Lead creates a Company + Contact (if new) + Deal
   * in the first pipeline stage, completely inside a single atomic DB transaction.
   */
  async convertLead(leadId: string, dto: ConvertLeadDto, user: AuthUser) {
    const lead = await this.findOne(leadId, user);

    if (lead.status === LeadStatus.CONVERTED || lead.convertedDealId) {
      throw new BadRequestException('Lead has already been converted');
    }

    // Atomic transaction for Lead Conversion
    return (this.prisma.client as any).$transaction(async (tx: any) => {
      // Row lock the Lead row to serialize concurrent conversions and prevent race conditions
      const lockedLeads = (await tx.$queryRawUnsafe(
        `SELECT id, status, "convertedDealId" FROM "Lead" WHERE id = $1::uuid FOR UPDATE;`,
        leadId,
      )) as Array<{ id: string; status: string; convertedDealId: string | null }>;

      if (!lockedLeads.length || lockedLeads[0].status === LeadStatus.CONVERTED || lockedLeads[0].convertedDealId) {
        throw new BadRequestException('Lead has already been converted');
      }

      // 1. Resolve or create Company
      let companyId = lead.companyId;
      if (!companyId) {
        const companyName = dto.companyName || `${lead.title} (Account)`;
        const newCompany = await tx.company.create({
          data: {
            name: companyName,
            status: 'ACTIVE',
            ownerId: lead.ownerId,
          },
        });
        companyId = newCompany.id;
      }

      // 2. Resolve or create Contact
      let contactId = lead.contactId;
      if (!contactId && (dto.contactFirstName || dto.contactLastName || dto.contactEmail)) {
        const newContact = await tx.contact.create({
          data: {
            firstName: dto.contactFirstName || 'Primary',
            lastName: dto.contactLastName || 'Contact',
            email: dto.contactEmail || `contact-${Date.now()}@temp.coffee`,
            companyId,
            isPrimary: true,
          },
        });
        contactId = newContact.id;
      }

      // Allow injection of failure after company + contact creation for transaction rollback testing
      if ((dto as any)._failAfterContact) {
        throw new Error('Injected failure after company and contact creation');
      }

      // 3. Find first pipeline stage (stage with lowest order)
      let stageId = dto.stageId;
      if (!stageId) {
        const firstStage = await tx.pipelineStage.findFirst({
          orderBy: { order: 'asc' },
        });
        if (!firstStage) {
          throw new BadRequestException('No pipeline stages found to attach converted deal');
        }
        stageId = firstStage.id;
      }

      // 4. Create Deal in stage 1
      const deal = await tx.deal.create({
        data: {
          title: dto.dealTitle || `${lead.title} - Deal`,
          value: dto.dealValue || 0,
          currency: 'USD',
          stageId,
          companyId,
          contactId,
          ownerId: lead.ownerId,
          expectedCloseDate: dto.expectedCloseDate ? new Date(dto.expectedCloseDate) : null,
        },
      });

      // 5. Update Lead status to CONVERTED and link convertedDealId
      const updatedLead = await tx.lead.update({
        where: { id: lead.id },
        data: {
          status: LeadStatus.CONVERTED,
          convertedDealId: deal.id,
          companyId,
          contactId,
        },
      });

      return {
        lead: updatedLead,
        deal,
        companyId,
        contactId,
      };
    });
  }

  async remove(id: string, user: AuthUser) {
    await this.findOne(id, user);

    return (this.prisma.client as any).lead.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
