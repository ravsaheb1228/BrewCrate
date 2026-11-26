import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Permission, hasAllPermissions, UserRole } from '@brewcrate/shared';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<Permission[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest();
    if (!user || !user.role) {
      throw new ForbiddenException('User context missing or unauthenticated');
    }

    // Universal Admin access
    if (user.role === UserRole.ADMIN) {
      return true;
    }

    const permitted = hasAllPermissions(user.role, requiredPermissions);
    if (!permitted) {
      throw new ForbiddenException(
        `Access denied. Role ${user.role} lacks required permissions: [${requiredPermissions.join(', ')}]`,
      );
    }

    return true;
  }
}
