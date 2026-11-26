import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { PrismaService } from '../../database/prisma.service';
import { AuditAction } from '@brewcrate/shared';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'refreshtoken',
  'refreshtokenhash',
  'secret',
  'authorization',
  'creditcard',
  'cardnumber',
  'cvv',
]);

export function redactSecrets(obj: any): any {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj !== 'object') return obj;

  if (Array.isArray(obj)) {
    return obj.map((item) => redactSecrets(item));
  }

  const sanitized: Record<string, any> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      sanitized[key] = '[REDACTED]';
    } else if (typeof val === 'object') {
      sanitized[key] = redactSecrets(val);
    } else {
      sanitized[key] = val;
    }
  }
  return sanitized;
}

@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditLogInterceptor.name);

  constructor(private readonly prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const method = request.method;

    // Only audit state-modifying requests: POST, PUT, PATCH, DELETE
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      return next.handle();
    }

    const user = request.user;
    const ip = request.ip || request.connection?.remoteAddress || '';
    const userAgent = request.headers['user-agent'] || '';
    const originalBody = redactSecrets(request.body);

    let action: AuditAction = AuditAction.CREATE;
    if (method === 'PATCH' || method === 'PUT') action = AuditAction.UPDATE;
    if (method === 'DELETE') action = AuditAction.DELETE;

    return next.handle().pipe(
      tap(async (response) => {
        try {
          const entityType = this.extractEntityType(request.path);
          const entityId = request.params?.id || response?.data?.id || response?.id || 'unknown';

          if (entityType) {
            await (this.prisma.client as any).auditLog.create({
              data: {
                userId: user?.id || null,
                action,
                entityType,
                entityId: String(entityId),
                before: method === 'PATCH' || method === 'PUT' ? originalBody : null,
                after: redactSecrets(response?.data || response),
                ipAddress: ip.slice(0, 45),
                userAgent: userAgent.slice(0, 255),
              },
            });
          }
        } catch (err) {
          this.logger.error('Failed to record audit log', err);
        }
      }),
    );
  }

  private extractEntityType(path: string): string | null {
    const segments = path.split('/').filter(Boolean);
    const relevant = segments.find((s) =>
      [
        'users',
        'companies',
        'contacts',
        'leads',
        'deals',
        'products',
        'suppliers',
        'purchase-orders',
        'quotes',
        'invoices',
        'payments',
      ].includes(s),
    );
    if (!relevant) return null;
    return relevant.slice(0, 1).toUpperCase() + relevant.slice(1);
  }
}
