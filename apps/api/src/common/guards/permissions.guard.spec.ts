import { Reflector } from '@nestjs/core';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { PermissionsGuard } from './permissions.guard';
import { Permission, UserRole } from '@brewcrate/shared';

describe('PermissionsGuard & Explicit Permission Matrix', () => {
  let guard: PermissionsGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new PermissionsGuard(reflector);
  });

  const createMockContext = (user: any): ExecutionContext =>
    ({
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    }) as any;

  it('allows access if no permissions are required', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    const context = createMockContext({ role: UserRole.SALES_REP });
    expect(guard.canActivate(context)).toBe(true);
  });

  it('allows ADMIN universal access for any permission', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Permission.USERS_MANAGE]);
    const context = createMockContext({ role: UserRole.ADMIN });
    expect(guard.canActivate(context)).toBe(true);
  });

  it('allows SALES_MANAGER to perform sales actions', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([
      Permission.LEADS_ASSIGN,
      Permission.DEALS_WRITE,
    ]);
    const context = createMockContext({ role: UserRole.SALES_MANAGER });
    expect(guard.canActivate(context)).toBe(true);
  });

  it('strictly forbids ACCOUNTANT and INVENTORY_MANAGER from sales rights (Requirement 4)', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Permission.DEALS_WRITE]);

    const contextAccountant = createMockContext({ role: UserRole.ACCOUNTANT });
    expect(() => guard.canActivate(contextAccountant)).toThrow(ForbiddenException);

    const contextInventory = createMockContext({ role: UserRole.INVENTORY_MANAGER });
    expect(() => guard.canActivate(contextInventory)).toThrow(ForbiddenException);
  });

  it('allows INVENTORY_MANAGER to manage stock and purchase orders', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([
      Permission.INVENTORY_MANAGE,
      Permission.PURCHASE_ORDERS_WRITE,
    ]);
    const context = createMockContext({ role: UserRole.INVENTORY_MANAGER });
    expect(guard.canActivate(context)).toBe(true);
  });

  it('allows ACCOUNTANT to record payments and invoices, but forbids stock management', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([
      Permission.PAYMENTS_RECORD,
      Permission.INVOICES_WRITE,
    ]);
    const context = createMockContext({ role: UserRole.ACCOUNTANT });
    expect(guard.canActivate(context)).toBe(true);

    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Permission.INVENTORY_MANAGE]);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });
});
