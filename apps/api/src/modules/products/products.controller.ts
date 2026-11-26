import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ProductsService } from './products.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  Permission,
  CreateProductDto,
  UpdateProductDto,
  AdjustStockDto,
  AuthUser,
} from '@brewcrate/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('products')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  @RequirePermissions(Permission.PRODUCTS_READ)
  @ApiOperation({ summary: 'List all products with category filter and search' })
  @ApiQuery({ name: 'category', required: false, type: String })
  async findAll(
    @Query() pagination: PaginationDto,
    @Query('category') category?: string,
  ) {
    return this.productsService.findAll(pagination, category);
  }

  @Get(':id')
  @RequirePermissions(Permission.PRODUCTS_READ)
  @ApiOperation({ summary: 'Get single product details with stock movement ledger' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.productsService.findOne(id);
  }

  @Post()
  @RequirePermissions(Permission.PRODUCTS_WRITE)
  @ApiOperation({ summary: 'Create a new product SKU' })
  async create(
    @Body() dto: CreateProductDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.productsService.create(dto, user);
  }

  @Patch(':id')
  @RequirePermissions(Permission.PRODUCTS_WRITE)
  @ApiOperation({ summary: 'Update product properties' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.productsService.update(id, dto, user);
  }

  @Post('adjust')
  @RequirePermissions(Permission.STOCK_ADJUST)
  @ApiOperation({ summary: 'Record manual stock movement (PURCHASE, ADJUSTMENT, RETURN)' })
  async adjustStock(
    @Body() dto: AdjustStockDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.productsService.adjustStock(dto, user);
  }
}
