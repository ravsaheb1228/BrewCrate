import { UserRole } from '../enums';

export interface OwnershipScopingUser {
  id: string;
  role: UserRole;
}

export type EntityTypeForScoping = 'Company' | 'Contact' | 'Deal' | 'Lead' | 'Task' | 'Quote' | 'Invoice';

/**
 * Requirement 5: Shared ownership-scoping helper for list queries.
 * For SALES_REP:
 *   - Company: ownerId == user.id
 *   - Contact: company.ownerId == user.id
 *   - Deal: ownerId == user.id
 *   - Lead: ownerId == user.id
 *   - Task: assigneeId == user.id
 * For ADMIN, SALES_MANAGER (and roles with global read): returns unmodified where filter.
 */
export function applyOwnershipScope<T extends Record<string, any>>(
  entityType: EntityTypeForScoping,
  user: OwnershipScopingUser,
  existingWhere: T = {} as T,
): T {
  // ADMIN and SALES_MANAGER have global scope across the whole CRM
  if (user.role === UserRole.ADMIN || user.role === UserRole.SALES_MANAGER) {
    return existingWhere;
  }

  // ACCOUNTANT has read-only visibility for invoices/deals/companies/contacts
  if (user.role === UserRole.ACCOUNTANT) {
    return existingWhere;
  }

  // SALES_REP is strictly restricted to owned records
  if (user.role === UserRole.SALES_REP) {
    switch (entityType) {
      case 'Company':
        return { ...existingWhere, ownerId: user.id };
      case 'Contact':
        return {
          ...existingWhere,
          company: {
            ...(existingWhere.company || {}),
            ownerId: user.id,
          },
        };
      case 'Deal':
        return { ...existingWhere, ownerId: user.id };
      case 'Lead':
        return { ...existingWhere, ownerId: user.id };
      case 'Task':
        return { ...existingWhere, assigneeId: user.id };
      case 'Quote':
        return {
          ...existingWhere,
          company: {
            ...(existingWhere.company || {}),
            ownerId: user.id,
          },
        };
      case 'Invoice':
        return {
          ...existingWhere,
          company: {
            ...(existingWhere.company || {}),
            ownerId: user.id,
          },
        };
    }
  }

  return existingWhere;
}
