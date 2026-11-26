import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CreateActivityDto, PaginatedResponse, AuthUser } from '@brewcrate/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class ActivitiesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(pagination: PaginationDto, filters?: { companyId?: string; contactId?: string; dealId?: string; leadId?: string }): Promise<PaginatedResponse<any>> {
    const where: any = {};
    if (filters?.companyId) where.companyId = filters.companyId;
    if (filters?.contactId) where.contactId = filters.contactId;
    if (filters?.dealId) where.dealId = filters.dealId;
    if (filters?.leadId) where.leadId = filters.leadId;

    if (pagination.search) {
      where.OR = [
        { subject: { contains: pagination.search, mode: 'insensitive' } },
        { body: { contains: pagination.search, mode: 'insensitive' } },
      ];
    }

    const [total, data] = await Promise.all([
      (this.prisma.client as any).activity.count({ where }),
      (this.prisma.client as any).activity.findMany({
        where,
        skip: pagination.skip,
        take: pagination.limit,
        orderBy: { occurredAt: pagination.sortOrder || 'desc' },
        include: {
          createdBy: { select: { id: true, name: true, email: true } },
          company: { select: { id: true, name: true } },
          contact: { select: { id: true, firstName: true, lastName: true } },
          deal: { select: { id: true, title: true } },
          lead: { select: { id: true, title: true } },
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

  async findOne(id: string) {
    const activity = await (this.prisma.client as any).activity.findUnique({
      where: { id },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        company: true,
        contact: true,
        deal: true,
        lead: true,
      },
    });

    if (!activity) throw new NotFoundException(`Activity with ID ${id} not found`);
    return activity;
  }

  async create(dto: CreateActivityDto, user: AuthUser) {
    // Check constraint: At least one FK must be provided
    if (!dto.leadId && !dto.dealId && !dto.companyId && !dto.contactId) {
      throw new BadRequestException('At least one related entity (company, contact, lead, or deal) must be set');
    }

    return (this.prisma.client as any).activity.create({
      data: {
        type: dto.type,
        subject: dto.subject,
        body: dto.body,
        occurredAt: dto.occurredAt ? new Date(dto.occurredAt) : new Date(),
        createdById: user.id,
        leadId: dto.leadId || null,
        dealId: dto.dealId || null,
        companyId: dto.companyId || null,
        contactId: dto.contactId || null,
      },
      include: {
        createdBy: { select: { id: true, name: true } },
      },
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    return (this.prisma.client as any).activity.delete({
      where: { id },
    });
  }
}
