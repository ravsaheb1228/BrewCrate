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
import { TasksService } from './tasks.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permission, CreateTaskDto, UpdateTaskDto, AuthUser, TaskStatus } from '@brewcrate/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('tasks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('tasks')
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Get()
  @RequirePermissions(Permission.TASKS_READ)
  @ApiOperation({ summary: 'List tasks with due date grouping (overdue, today, upcoming) and timezone support' })
  @ApiQuery({ name: 'filter', enum: ['overdue', 'today', 'upcoming', 'all'], required: false })
  @ApiQuery({ name: 'tz', description: 'User timezone e.g. America/New_York, Europe/London, or UTC', required: false })
  async findAll(
    @Query() pagination: PaginationDto,
    @CurrentUser() user: AuthUser,
    @Query('filter') filter?: 'overdue' | 'today' | 'upcoming' | 'all',
    @Query('tz') tz?: string,
  ) {
    return this.tasksService.findAll(pagination, user, filter, tz);
  }

  @Get(':id')
  @RequirePermissions(Permission.TASKS_READ)
  @ApiOperation({ summary: 'Get task by ID' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.tasksService.findOne(id);
  }

  @Post()
  @RequirePermissions(Permission.TASKS_WRITE)
  @ApiOperation({ summary: 'Create a new scheduled task' })
  async create(
    @Body() dto: CreateTaskDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tasksService.create(dto, user);
  }

  @Patch(':id')
  @RequirePermissions(Permission.TASKS_WRITE)
  @ApiOperation({ summary: 'Update task details' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.tasksService.update(id, dto);
  }

  @Patch(':id/status')
  @RequirePermissions(Permission.TASKS_WRITE)
  @ApiOperation({ summary: 'Update task completion status' })
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('status') status: TaskStatus,
  ) {
    return this.tasksService.updateStatus(id, status);
  }

  @Delete(':id')
  @RequirePermissions(Permission.TASKS_WRITE)
  @ApiOperation({ summary: 'Delete task' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.tasksService.remove(id);
  }
}
