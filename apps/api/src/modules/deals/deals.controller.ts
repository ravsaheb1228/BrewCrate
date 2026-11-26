import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { DealsService } from './deals.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  Permission,
  CreateDealDto,
  UpdateDealDto,
  MoveDealDto,
  AuthUser,
} from '@brewcrate/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('deals')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('deals')
export class DealsController {
  constructor(private readonly dealsService: DealsService) {}

  @Get('kanban')
  @RequirePermissions(Permission.DEALS_READ)
  @ApiOperation({ summary: 'Get Kanban board stages and positioned deals' })
  async getKanban(@CurrentUser() user: AuthUser) {
    return this.dealsService.getKanban(user);
  }

  @Get()
  @RequirePermissions(Permission.DEALS_READ)
  @ApiOperation({ summary: 'List deals with pagination, stage filter, and pg_trgm title search' })
  @ApiQuery({ name: 'stageId', required: false, type: String })
  async findAll(
    @Query() pagination: PaginationDto,
    @CurrentUser() user: AuthUser,
    @Query('stageId') stageId?: string,
  ) {
    return this.dealsService.findAll(pagination, user, stageId);
  }

  @Get(':id')
  @RequirePermissions(Permission.DEALS_READ)
  @ApiOperation({ summary: 'Get single deal by ID with activities and quotes' })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.dealsService.findOne(id, user);
  }

  @Post()
  @RequirePermissions(Permission.DEALS_WRITE)
  @ApiOperation({ summary: 'Create a new deal with initial position' })
  async create(
    @Body() dto: CreateDealDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.dealsService.create(dto, user);
  }

  @Patch(':id/stage')
  @RequirePermissions(Permission.DEALS_WRITE)
  @ApiOperation({ summary: 'Move deal to a new stage (validates lostReason, won prompts, optimistic locking)' })
  async moveStage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MoveDealDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.dealsService.moveStage(id, dto, user);
  }

  @Patch(':id')
  @RequirePermissions(Permission.DEALS_WRITE)
  @ApiOperation({ summary: 'Update deal attributes (supports optimistic locking version)' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDealDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.dealsService.update(id, dto, user);
  }

  @Delete(':id')
  @RequirePermissions(Permission.DEALS_WRITE)
  @ApiOperation({ summary: 'Soft delete deal' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.dealsService.remove(id, user);
  }
}
