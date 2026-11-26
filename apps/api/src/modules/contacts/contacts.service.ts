import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  CreateContactDto,
  UpdateContactDto,
  PaginatedResponse,
  applyOwnershipScope,
  AuthUser,
  UserRole,
} from '@brewcrate/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class ContactsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(pagination: PaginationDto, user: AuthUser): Promise<PaginatedResponse<any>> {
    let where: any = {};

    if (pagination.search) {
      where.OR = [
        { firstName: { contains: pagination.search, mode: 'insensitive' } },
        { lastName: { contains: pagination.search, mode: 'insensitive' } },
        { email: { contains: pagination.search, mode: 'insensitive' } },
        { jobTitle: { contains: pagination.search, mode: 'insensitive' } },
      ];
    }

    // Requirement 5: Contacts ownership check via company.ownerId
    where = applyOwnershipScope('Contact', user, where);

    const [total, data] = await Promise.all([
      (this.prisma.client as any).contact.count({ where }),
      (this.prisma.client as any).contact.findMany({
        where,
        skip: pagination.skip,
        take: pagination.limit,
        orderBy: { [pagination.sortBy || 'createdAt']: pagination.sortOrder || 'desc' },
        include: {
          company: { select: { id: true, name: true, ownerId: true } },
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
    const contact = await (this.prisma.client as any).contact.findUnique({
      where: { id },
      include: {
        company: true,
        deals: true,
        activities: { orderBy: { occurredAt: 'desc' }, take: 10 },
        tasks: { orderBy: { dueDate: 'asc' }, take: 10 },
      },
    });

    if (!contact) throw new NotFoundException(`Contact with ID ${id} not found`);

    if (user.role === UserRole.SALES_REP && contact.company?.ownerId !== user.id) {
      throw new ForbiddenException('Access denied: You do not own the company for this contact');
    }

    return contact;
  }

  async create(dto: CreateContactDto, user: AuthUser) {
    // Verify company existence & ownership
    const company = await (this.prisma.client as any).company.findUnique({
      where: { id: dto.companyId },
    });

    if (!company) throw new NotFoundException('Target company not found');
    if (user.role === UserRole.SALES_REP && company.ownerId !== user.id) {
      throw new ForbiddenException('Access denied: Cannot add contact to a company you do not own');
    }

    return (this.prisma.client as any).contact.create({
      data: {
        firstName: dto.firstName,
        lastName: dto.lastName,
        email: dto.email.toLowerCase(),
        phone: dto.phone,
        jobTitle: dto.jobTitle,
        isPrimary: dto.isPrimary || false,
        companyId: dto.companyId,
      },
      include: {
        company: { select: { id: true, name: true } },
      },
    });
  }

  async update(id: string, dto: UpdateContactDto, user: AuthUser) {
    await this.findOne(id, user);

    return (this.prisma.client as any).contact.update({
      where: { id },
      data: dto,
    });
  }

  async remove(id: string, user: AuthUser) {
    await this.findOne(id, user);

    return (this.prisma.client as any).contact.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
