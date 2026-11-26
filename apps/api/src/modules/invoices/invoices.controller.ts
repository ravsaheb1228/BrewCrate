import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { InvoicesService } from './invoices.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  Permission,
  CreateInvoiceDto,
  RecordPaymentDto,
  AuthUser,
} from '@brewcrate/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('invoices')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  @Get()
  @RequirePermissions(Permission.INVOICES_READ)
  @ApiOperation({ summary: 'List all invoices with status filter and pagination' })
  @ApiQuery({ name: 'status', required: false, type: String })
  async findAll(
    @Query() pagination: PaginationDto,
    @CurrentUser() user: AuthUser,
    @Query('status') status?: string,
  ) {
    return this.invoicesService.findAll(pagination, user, status);
  }

  @Get(':id')
  @RequirePermissions(Permission.INVOICES_READ)
  @ApiOperation({ summary: 'Get invoice details with payments and line items' })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.invoicesService.findOne(id, user);
  }

  @Post()
  @RequirePermissions(Permission.INVOICES_WRITE)
  @ApiOperation({ summary: 'Create a new draft invoice' })
  async create(
    @Body() dto: CreateInvoiceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.invoicesService.create(dto, user);
  }

  @Post(':id/issue')
  @RequirePermissions(Permission.INVOICES_WRITE)
  @ApiOperation({ summary: 'Issue invoice: assigns gapless INV number and deducts stock' })
  async issue(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.invoicesService.issue(id, user);
  }

  @Post('payments')
  @RequirePermissions(Permission.PAYMENTS_RECORD)
  @ApiOperation({ summary: 'Record payment against an invoice (auto status update, rejects overpayment)' })
  async recordPayment(
    @Body() dto: RecordPaymentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.invoicesService.recordPayment(dto, user);
  }
}
