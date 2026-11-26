import { Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '@brewcrate/shared';
import { JobsService } from './jobs.service';

@ApiTags('jobs')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('jobs')
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Post('stock-alerts/run')
  @Roles(UserRole.ADMIN, UserRole.INVENTORY_MANAGER)
  @ApiOperation({ summary: 'Trigger low-stock alert scan across all warehouse inventory' })
  async triggerStockAlerts() {
    return this.jobsService.runStockAlerts();
  }

  @Post('overdue-invoices/run')
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTANT)
  @ApiOperation({ summary: 'Trigger overdue invoice reminders and email dispatches' })
  async triggerOverdueReminders() {
    return this.jobsService.runOverdueInvoiceReminders();
  }

  @Get('status')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Check status of background job runners' })
  async getStatus() {
    return {
      status: 'active',
      jobs: ['stock-alerts', 'overdue-invoices'],
      configuredSmtp: process.env.SMTP_HOST || 'localhost',
    };
  }
}
