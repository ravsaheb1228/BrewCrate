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
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { LeadsService } from './leads.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { ResourceOwnerGuard } from '../../common/guards/resource-owner.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permission, CreateLeadDto, UpdateLeadDto, ConvertLeadDto, AuthUser } from '@brewcrate/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('leads')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard, ResourceOwnerGuard)
@Controller('leads')
export class LeadsController {
  constructor(private readonly leadsService: LeadsService) {}

  @Get()
  @RequirePermissions(Permission.LEADS_READ)
  @ApiOperation({ summary: 'List leads with filtering and pagination' })
  async findAll(
    @Query() pagination: PaginationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.leadsService.findAll(pagination, user);
  }

  @Get(':id')
  @RequirePermissions(Permission.LEADS_READ)
  @ApiOperation({ summary: 'Get lead by ID' })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.leadsService.findOne(id, user);
  }

  @Post()
  @RequirePermissions(Permission.LEADS_WRITE)
  @ApiOperation({ summary: 'Create a new sales lead' })
  async create(
    @Body() dto: CreateLeadDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.leadsService.create(dto, user);
  }

  @Patch(':id')
  @RequirePermissions(Permission.LEADS_WRITE)
  @ApiOperation({ summary: 'Update lead status or details' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLeadDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.leadsService.update(id, dto, user);
  }

  @Post(':id/convert')
  @RequirePermissions(Permission.LEADS_WRITE)
  @ApiOperation({ summary: 'Convert lead to Company + Contact + Deal in pipeline stage 1' })
  async convert(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConvertLeadDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.leadsService.convertLead(id, dto, user);
  }

  @Delete(':id')
  @RequirePermissions(Permission.LEADS_WRITE)
  @ApiOperation({ summary: 'Soft-delete lead' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.leadsService.remove(id, user);
  }
}
