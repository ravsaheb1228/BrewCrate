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
import { CompaniesService } from './companies.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { ResourceOwnerGuard } from '../../common/guards/resource-owner.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permission, CreateCompanyDto, UpdateCompanyDto, AuthUser } from '@brewcrate/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('companies')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard, ResourceOwnerGuard)
@Controller('companies')
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Get()
  @RequirePermissions(Permission.COMPANIES_READ)
  @ApiOperation({ summary: 'List companies with search, pagination, and ownership filtering' })
  async findAll(
    @Query() pagination: PaginationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.companiesService.findAll(pagination, user);
  }

  @Get(':id')
  @RequirePermissions(Permission.COMPANIES_READ)
  @ApiOperation({ summary: 'Get company by ID with contacts, deals, and activity timeline' })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.companiesService.findOne(id, user);
  }

  @Post()
  @RequirePermissions(Permission.COMPANIES_WRITE)
  @ApiOperation({ summary: 'Create a new customer account/company' })
  async create(
    @Body() dto: CreateCompanyDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.companiesService.create(dto, user);
  }

  @Patch(':id')
  @RequirePermissions(Permission.COMPANIES_WRITE)
  @ApiOperation({ summary: 'Update company details' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCompanyDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.companiesService.update(id, dto, user);
  }

  @Delete(':id')
  @RequirePermissions(Permission.COMPANIES_WRITE)
  @ApiOperation({ summary: 'Soft-delete company account' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.companiesService.remove(id, user);
  }
}
