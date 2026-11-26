import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  CreateTaskDto,
  UpdateTaskDto,
  PaginatedResponse,
  applyOwnershipScope,
  AuthUser,
  UserRole,
  TaskStatus,
} from '@brewcrate/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    pagination: PaginationDto,
    user: AuthUser,
    filter?: 'overdue' | 'today' | 'upcoming' | 'all',
  ): Promise<PaginatedResponse<any>> {
    let where: any = {};

    // Date grouping filter
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    if (filter === 'overdue') {
      where.dueDate = { lt: startOfToday };
      where.status = { notIn: [TaskStatus.COMPLETED, TaskStatus.CANCELLED] };
    } else if (filter === 'today') {
      where.dueDate = { gte: startOfToday, lte: endOfToday };
    } else if (filter === 'upcoming') {
      where.dueDate = { gt: endOfToday };
      where.status = { notIn: [TaskStatus.COMPLETED, TaskStatus.CANCELLED] };
    }

    if (pagination.search) {
      where.OR = [
        { title: { contains: pagination.search, mode: 'insensitive' } },
        { description: { contains: pagination.search, mode: 'insensitive' } },
      ];
    }

    // Reps see tasks assigned to them
    where = applyOwnershipScope('Task', user, where);

    const [total, data] = await Promise.all([
      (this.prisma.client as any).task.count({ where }),
      (this.prisma.client as any).task.findMany({
        where,
        skip: pagination.skip,
        take: pagination.limit,
        orderBy: { dueDate: pagination.sortOrder || 'asc' },
        include: {
          assignee: { select: { id: true, name: true, email: true } },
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
    const task = await (this.prisma.client as any).task.findUnique({
      where: { id },
      include: {
        assignee: { select: { id: true, name: true, email: true } },
        company: true,
        contact: true,
        deal: true,
        lead: true,
      },
    });

    if (!task) throw new NotFoundException(`Task with ID ${id} not found`);
    return task;
  }

  async create(dto: CreateTaskDto, user: AuthUser) {
    if (!dto.leadId && !dto.dealId && !dto.companyId && !dto.contactId) {
      throw new BadRequestException('At least one related entity (company, contact, lead, or deal) must be set');
    }

    const assigneeId =
      user.role === UserRole.ADMIN || user.role === UserRole.SALES_MANAGER
        ? dto.assigneeId || user.id
        : user.id;

    return (this.prisma.client as any).task.create({
      data: {
        title: dto.title,
        description: dto.description || null,
        dueDate: new Date(dto.dueDate),
        status: dto.status || TaskStatus.PENDING,
        priority: dto.priority || 'MEDIUM',
        assigneeId,
        leadId: dto.leadId || null,
        dealId: dto.dealId || null,
        companyId: dto.companyId || null,
        contactId: dto.contactId || null,
      },
      include: {
        assignee: { select: { id: true, name: true } },
      },
    });
  }

  async update(id: string, dto: UpdateTaskDto) {
    await this.findOne(id);
    const updateData: any = { ...dto };
    if (dto.dueDate) {
      updateData.dueDate = new Date(dto.dueDate);
    }

    return (this.prisma.client as any).task.update({
      where: { id },
      data: updateData,
    });
  }

  async updateStatus(id: string, status: TaskStatus) {
    await this.findOne(id);
    return (this.prisma.client as any).task.update({
      where: { id },
      data: { status },
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    return (this.prisma.client as any).task.delete({
      where: { id },
    });
  }
}
