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
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { QuotesService } from './quotes.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permission, CreateQuoteDto, AuthUser } from '@brewcrate/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('quotes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('quotes')
export class QuotesController {
  constructor(private readonly quotesService: QuotesService) {}

  @Get()
  @RequirePermissions(Permission.QUOTES_READ)
  @ApiOperation({ summary: 'List all quotes with pagination and search' })
  async findAll(
    @Query() pagination: PaginationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.quotesService.findAll(pagination, user);
  }

  @Get(':id')
  @RequirePermissions(Permission.QUOTES_READ)
  @ApiOperation({ summary: 'Get quote by ID with items and pricing' })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.quotesService.findOne(id, user);
  }

  @Post()
  @RequirePermissions(Permission.QUOTES_WRITE)
  @ApiOperation({ summary: 'Create a new quote with sequential QTE number' })
  async create(
    @Body() dto: CreateQuoteDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.quotesService.create(dto, user);
  }

  @Post(':id/convert')
  @RequirePermissions(Permission.INVOICES_WRITE)
  @ApiOperation({ summary: 'Convert quote into an invoice with price snapshots' })
  async convertToInvoice(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.quotesService.convertToInvoice(id, user);
  }
}
