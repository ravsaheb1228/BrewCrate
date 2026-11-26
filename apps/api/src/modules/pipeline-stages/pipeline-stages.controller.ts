import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { PipelineStagesService } from './pipeline-stages.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import {
  Permission,
  CreatePipelineStageDto,
  UpdatePipelineStageDto,
  ReorderPipelineStagesDto,
} from '@brewcrate/shared';

@ApiTags('pipeline-stages')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('pipeline-stages')
export class PipelineStagesController {
  constructor(private readonly stagesService: PipelineStagesService) {}

  @Get()
  @RequirePermissions(Permission.DEALS_READ)
  @ApiOperation({ summary: 'List all pipeline stages ordered by display order' })
  async findAll() {
    return this.stagesService.findAll();
  }

  @Get(':id')
  @RequirePermissions(Permission.DEALS_READ)
  @ApiOperation({ summary: 'Get pipeline stage by ID with deal counts' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.stagesService.findOne(id);
  }

  @Post()
  @RequirePermissions(Permission.DEALS_WRITE)
  @ApiOperation({ summary: 'Create a new pipeline stage' })
  async create(@Body() dto: CreatePipelineStageDto) {
    return this.stagesService.create(dto);
  }

  @Patch('reorder')
  @RequirePermissions(Permission.DEALS_WRITE)
  @ApiOperation({ summary: 'Reorder pipeline stages' })
  async reorder(@Body() dto: ReorderPipelineStagesDto) {
    return this.stagesService.reorder(dto);
  }

  @Patch(':id')
  @RequirePermissions(Permission.DEALS_WRITE)
  @ApiOperation({ summary: 'Update pipeline stage properties' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePipelineStageDto,
  ) {
    return this.stagesService.update(id, dto);
  }

  @Delete(':id')
  @RequirePermissions(Permission.DEALS_WRITE)
  @ApiOperation({ summary: 'Delete pipeline stage (guarded against active deals)' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.stagesService.remove(id);
  }
}
