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
import { ContactsService } from './contacts.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { ResourceOwnerGuard } from '../../common/guards/resource-owner.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permission, CreateContactDto, UpdateContactDto, AuthUser } from '@brewcrate/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('contacts')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard, ResourceOwnerGuard)
@Controller('contacts')
export class ContactsController {
  constructor(private readonly contactsService: ContactsService) {}

  @Get()
  @RequirePermissions(Permission.CONTACTS_READ)
  @ApiOperation({ summary: 'List contacts with search, pagination, and ownership scoping' })
  async findAll(
    @Query() pagination: PaginationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contactsService.findAll(pagination, user);
  }

  @Get(':id')
  @RequirePermissions(Permission.CONTACTS_READ)
  @ApiOperation({ summary: 'Get contact by ID' })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contactsService.findOne(id, user);
  }

  @Post()
  @RequirePermissions(Permission.CONTACTS_WRITE)
  @ApiOperation({ summary: 'Create a new contact person for a company' })
  async create(
    @Body() dto: CreateContactDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contactsService.create(dto, user);
  }

  @Patch(':id')
  @RequirePermissions(Permission.CONTACTS_WRITE)
  @ApiOperation({ summary: 'Update contact details' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateContactDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contactsService.update(id, dto, user);
  }

  @Delete(':id')
  @RequirePermissions(Permission.CONTACTS_WRITE)
  @ApiOperation({ summary: 'Soft-delete contact' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contactsService.remove(id, user);
  }
}
