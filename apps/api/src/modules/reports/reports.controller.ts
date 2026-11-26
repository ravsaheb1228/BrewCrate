import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '@brewcrate/shared';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('revenue')
  @Roles(UserRole.ADMIN, UserRole.SALES_MANAGER, UserRole.ACCOUNTANT)
  @ApiOperation({ summary: 'Monthly revenue, cost of goods, and gross margin breakdown' })
  async getRevenueReport() {
    return this.reportsService.getRevenueReport();
  }

  @Get('ar-aging')
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTANT)
  @ApiOperation({ summary: 'Accounts Receivable (AR) aging analysis by 30-day brackets' })
  async getArAgingReport() {
    return this.reportsService.getArAgingReport();
  }

  @Get('kpis')
  @Roles(UserRole.ADMIN, UserRole.SALES_MANAGER, UserRole.ACCOUNTANT)
  @ApiOperation({ summary: 'Executive wholesale KPIs and green coffee inventory valuation' })
  async getExecutiveKpis() {
    return this.reportsService.getExecutiveKpis();
  }
}
