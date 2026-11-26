import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Permission, hasAllPermissions, UserRole } from '@brewcrate/shared';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';

export const IS_PUBLIC_KEY = 'isPublic';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // 1. Check if route is explicitly marked Public
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic === true) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;
    if (!user || !user.role) {
      throw new ForbiddenException('User context missing or unauthenticated');
    }

    // 2. Universal Admin access
    if (user.role === UserRole.ADMIN) {
      return true;
    }

    // 3. Check explicit required permissions
    const requiredPermissions = this.reflector.getAllAndOverride<Permission[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (requiredPermissions && requiredPermissions.length > 0) {
      const permitted = hasAllPermissions(user.role, requiredPermissions);
      if (!permitted) {
        throw new ForbiddenException(
          `Access denied. Role ${user.role} lacks required permissions: [${requiredPermissions.join(', ')}]`,
        );
      }
      return true;
    }

    // 4. Fallback check for explicit role-based decorator (e.g. users management)
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (requiredRoles && requiredRoles.length > 0) {
      if (requiredRoles.includes(user.role)) {
        return true;
      }
      throw new ForbiddenException(
        `Access denied. Role ${user.role} is not in allowed roles: [${requiredRoles.join(', ')}]`,
      );
    }

    // 5. Default-Deny: If no permissions and no roles are explicitly assigned to non-admin, deny!
    throw new ForbiddenException('Access denied: Endpoint enforces default-deny without explicit permissions');
  }
}
