import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  CreateCompanyDto,
  UpdateCompanyDto,
  PaginatedResponse,
  applyOwnershipScope,
  AuthUser,
  UserRole,
} from '@brewcrate/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class CompaniesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(pagination: PaginationDto, user: AuthUser): Promise<PaginatedResponse<any>> {
    let where: any = {};

    if (pagination.search) {
      where.OR = [
        { name: { contains: pagination.search, mode: 'insensitive' } },
        { industry: { contains: pagination.search, mode: 'insensitive' } },
        { city: { contains: pagination.search, mode: 'insensitive' } },
      ];
    }

    // Ownership scoping
    where = applyOwnershipScope('Company', user, where);

    const [total, data] = await Promise.all([
      (this.prisma.client as any).company.count({ where }),
      (this.prisma.client as any).company.findMany({
        where,
        skip: pagination.skip,
        take: pagination.limit,
        orderBy: { [pagination.sortBy || 'createdAt']: pagination.sortOrder || 'desc' },
        include: {
          owner: { select: { id: true, name: true, email: true } },
          _count: { select: { contacts: true, deals: true } },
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
    const company = await (this.prisma.client as any).company.findUnique({
      where: { id },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        contacts: true,
        deals: { include: { stage: true } },
        activities: { orderBy: { occurredAt: 'desc' }, take: 10 },
        tasks: { orderBy: { dueDate: 'asc' }, take: 10 },
      },
    });

    if (!company) throw new NotFoundException(`Company with ID ${id} not found`);

    if (user.role === UserRole.SALES_REP && company.ownerId !== user.id) {
      throw new ForbiddenException('Access denied: You do not own this company');
    }

    return company;
  }

  async create(dto: CreateCompanyDto, user: AuthUser) {
    const ownerId = user.role === UserRole.ADMIN || user.role === UserRole.SALES_MANAGER
      ? dto.ownerId || user.id
      : user.id;

    return (this.prisma.client as any).company.create({
      data: {
        name: dto.name,
        industry: dto.industry,
        website: dto.website || null,
        address: dto.address,
        city: dto.city,
        country: dto.country || 'US',
        status: dto.status || 'PROSPECT',
        ownerId,
      },
      include: {
        owner: { select: { id: true, name: true } },
      },
    });
  }

  async update(id: string, dto: UpdateCompanyDto, user: AuthUser) {
    await this.findOne(id, user);

    const updateData: any = { ...dto };
    if (user.role === UserRole.SALES_REP) {
      delete updateData.ownerId; // Sales reps cannot reassign company owner
    }

    return (this.prisma.client as any).company.update({
      where: { id },
      data: updateData,
    });
  }

  async remove(id: string, user: AuthUser) {
    await this.findOne(id, user);
    return (this.prisma.client as any).company.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
