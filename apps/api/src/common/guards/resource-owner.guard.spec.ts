import { ExecutionContext, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ResourceOwnerGuard } from './resource-owner.guard';
import { UserRole } from '@brewcrate/shared';

describe('ResourceOwnerGuard', () => {
  let guard: ResourceOwnerGuard;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      client: {
        deal: { findUnique: jest.fn() },
        lead: { findUnique: jest.fn() },
        company: { findUnique: jest.fn() },
        contact: { findUnique: jest.fn() },
      },
    };
    guard = new ResourceOwnerGuard(mockPrisma);
  });

  const createMockContext = (user: any, path: string, params: any): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ user, path, params }),
      }),
    }) as any;

  it('allows ADMIN and SALES_MANAGER to access any resource without ownership check', async () => {
    const contextAdmin = createMockContext(
      { id: 'admin-1', role: UserRole.ADMIN },
      '/api/v1/deals/deal-123',
      { id: 'deal-123' },
    );
    expect(await guard.canActivate(contextAdmin)).toBe(true);

    const contextManager = createMockContext(
      { id: 'mgr-1', role: UserRole.SALES_MANAGER },
      '/api/v1/deals/deal-123',
      { id: 'deal-123' },
    );
    expect(await guard.canActivate(contextManager)).toBe(true);
    expect(mockPrisma.client.deal.findUnique).not.toHaveBeenCalled();
  });

  it('allows SALES_REP to access own deal', async () => {
    mockPrisma.client.deal.findUnique.mockResolvedValue({ ownerId: 'rep-1' });

    const context = createMockContext(
      { id: 'rep-1', role: UserRole.SALES_REP },
      '/api/v1/deals/deal-123',
      { id: 'deal-123' },
    );

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
  });

  it('rejects SALES_REP from accessing another rep deal', async () => {
    mockPrisma.client.deal.findUnique.mockResolvedValue({ ownerId: 'other-rep' });

    const context = createMockContext(
      { id: 'rep-1', role: UserRole.SALES_REP },
      '/api/v1/deals/deal-123',
      { id: 'deal-123' },
    );

    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it('verifies contact ownership via company.ownerId (Requirement 5)', async () => {
    mockPrisma.client.contact.findUnique.mockResolvedValue({
      company: { ownerId: 'rep-1' },
    });

    const context = createMockContext(
      { id: 'rep-1', role: UserRole.SALES_REP },
      '/api/v1/contacts/contact-789',
      { id: 'contact-789' },
    );

    expect(await guard.canActivate(context)).toBe(true);

    // If company belongs to another rep, access must be forbidden
    mockPrisma.client.contact.findUnique.mockResolvedValue({
      company: { ownerId: 'other-rep-99' },
    });
    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });
});
