import { Reflector } from '@nestjs/core';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { RolesGuard } from './roles.guard';
import { UserRole } from '@brewcrate/shared';

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  const createMockContext = (user: any): ExecutionContext =>
    ({
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    }) as any;

  it('allows access if no roles are defined on the handler or class', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    const context = createMockContext({ role: UserRole.SALES_REP });
    expect(guard.canActivate(context)).toBe(true);
  });

  it('allows ADMIN universal access even if specific role is required', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([UserRole.ACCOUNTANT]);
    const context = createMockContext({ role: UserRole.ADMIN });
    expect(guard.canActivate(context)).toBe(true);
  });

  it('allows access when user role matches required roles', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([
      UserRole.SALES_REP,
      UserRole.SALES_MANAGER,
    ]);
    const context = createMockContext({ role: UserRole.SALES_REP });
    expect(guard.canActivate(context)).toBe(true);
  });

  it('throws ForbiddenException when user role is not permitted', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([UserRole.ACCOUNTANT]);
    const context = createMockContext({ role: UserRole.SALES_REP });
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });
});
