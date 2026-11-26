import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { UserRole } from '@brewcrate/shared';
import { PrismaService } from '../../database/prisma.service';

/**
 * Resource-level ownership check:
 * A SALES_REP can only access entities they own (or contacts of companies they own).
 * ADMIN and SALES_MANAGER have global access.
 */
@Injectable()
export class ResourceOwnerGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;
    const resourceId = request.params?.id;

    if (!user) return false;
    // Admins and Managers have organization-wide visibility
    if (user.role === UserRole.ADMIN || user.role === UserRole.SALES_MANAGER) {
      return true;
    }

    // Only SALES_REP has ownership restrictions
    if (user.role !== UserRole.SALES_REP) {
      return true;
    }

    if (!resourceId) return true; // List operations are filtered in service layer

    const path = request.path.toLowerCase();

    if (path.includes('/deals')) {
      const deal = await (this.prisma.client as any).deal.findUnique({
        where: { id: resourceId },
        select: { ownerId: true },
      });
      if (!deal) throw new NotFoundException('Deal not found');
      if (deal.ownerId !== user.id) {
        throw new ForbiddenException('Access denied: You do not own this deal');
      }
    } else if (path.includes('/leads')) {
      const lead = await (this.prisma.client as any).lead.findUnique({
        where: { id: resourceId },
        select: { ownerId: true },
      });
      if (!lead) throw new NotFoundException('Lead not found');
      if (lead.ownerId !== user.id) {
        throw new ForbiddenException('Access denied: You do not own this lead');
      }
    } else if (path.includes('/companies')) {
      const company = await (this.prisma.client as any).company.findUnique({
        where: { id: resourceId },
        select: { ownerId: true },
      });
      if (!company) throw new NotFoundException('Company not found');
      if (company.ownerId !== user.id) {
        throw new ForbiddenException('Access denied: You do not own this company');
      }
    } else if (path.includes('/contacts')) {
      // Requirement 5: Contacts ownership check via company.ownerId
      const contact = await (this.prisma.client as any).contact.findUnique({
        where: { id: resourceId },
        select: { company: { select: { ownerId: true } } },
      });
      if (!contact) throw new NotFoundException('Contact not found');
      if (contact.company?.ownerId !== user.id) {
        throw new ForbiddenException('Access denied: You do not own the company for this contact');
      }
    }

    return true;
  }
}
