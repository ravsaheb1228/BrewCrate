import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  CreatePipelineStageDto,
  UpdatePipelineStageDto,
  ReorderPipelineStagesDto,
} from '@brewcrate/shared';

@Injectable()
export class PipelineStagesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return (this.prisma.client as any).pipelineStage.findMany({
      orderBy: { order: 'asc' },
      include: {
        _count: {
          select: { deals: { where: { deletedAt: null } } },
        },
      },
    });
  }

  async findOne(id: string) {
    const stage = await (this.prisma.client as any).pipelineStage.findUnique({
      where: { id },
      include: {
        _count: {
          select: { deals: { where: { deletedAt: null } } },
        },
      },
    });

    if (!stage) {
      throw new NotFoundException(`Pipeline stage with ID ${id} not found`);
    }

    return stage;
  }

  async create(dto: CreatePipelineStageDto) {
    return (this.prisma.client as any).pipelineStage.create({
      data: {
        name: dto.name,
        order: dto.order,
        probability: dto.probability ?? 0,
        isWon: dto.isWon ?? false,
        isLost: dto.isLost ?? false,
      },
    });
  }

  async update(id: string, dto: UpdatePipelineStageDto) {
    await this.findOne(id);

    return (this.prisma.client as any).pipelineStage.update({
      where: { id },
      data: dto,
    });
  }

  async reorder(dto: ReorderPipelineStagesDto) {
    return (this.prisma.client as any).$transaction(async (tx: any) => {
      const updates = dto.stageIds.map((stageId, index) =>
        tx.pipelineStage.update({
          where: { id: stageId },
          data: { order: index + 1 },
        }),
      );
      return Promise.all(updates);
    });
  }

  async remove(id: string) {
    await this.findOne(id);

    // Requirement 7: Stage delete is guarded if active deals exist
    const activeDealsCount = await (this.prisma.client as any).deal.count({
      where: { stageId: id, deletedAt: null },
    });

    if (activeDealsCount > 0) {
      throw new BadRequestException(
        `Cannot delete pipeline stage containing ${activeDealsCount} active deal(s). Reassign deals first.`,
      );
    }

    return (this.prisma.client as any).pipelineStage.delete({
      where: { id },
    });
  }
}
