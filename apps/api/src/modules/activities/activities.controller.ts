import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ActivitiesService } from './activities.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permission, CreateActivityDto, AuthUser } from '@brewcrate/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('activities')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('activities')
export class ActivitiesController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Get()
  @RequirePermissions(Permission.ACTIVITIES_READ)
  @ApiOperation({ summary: 'List CRM activities (calls, emails, meetings, notes)' })
  @ApiQuery({ name: 'companyId', required: false })
  @ApiQuery({ name: 'contactId', required: false })
  @ApiQuery({ name: 'dealId', required: false })
  @ApiQuery({ name: 'leadId', required: false })
  async findAll(
    @Query() pagination: PaginationDto,
    @Query('companyId') companyId?: string,
    @Query('contactId') contactId?: string,
    @Query('dealId') dealId?: string,
    @Query('leadId') leadId?: string,
  ) {
    return this.activitiesService.findAll(pagination, { companyId, contactId, dealId, leadId });
  }

  @Get(':id')
  @RequirePermissions(Permission.ACTIVITIES_READ)
  @ApiOperation({ summary: 'Get activity by ID' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.activitiesService.findOne(id);
  }

  @Post()
  @RequirePermissions(Permission.ACTIVITIES_WRITE)
  @ApiOperation({ summary: 'Log a new call, meeting, email, or note' })
  async create(
    @Body() dto: CreateActivityDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.activitiesService.create(dto, user);
  }

  @Delete(':id')
  @RequirePermissions(Permission.ACTIVITIES_WRITE)
  @ApiOperation({ summary: 'Delete activity log' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.activitiesService.remove(id);
  }
}
