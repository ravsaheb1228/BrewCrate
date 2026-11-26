import { UserRole } from '../enums';

export enum Permission {
  // Users & Administration
  USERS_MANAGE = 'USERS_MANAGE',
  AUDIT_LOG_VIEW = 'AUDIT_LOG_VIEW',

  // CRM: Companies & Contacts
  COMPANIES_READ = 'COMPANIES_READ',
  COMPANIES_WRITE = 'COMPANIES_WRITE',
  CONTACTS_READ = 'CONTACTS_READ',
  CONTACTS_WRITE = 'CONTACTS_WRITE',

  // CRM: Leads & Deals
  LEADS_READ = 'LEADS_READ',
  LEADS_WRITE = 'LEADS_WRITE',
  LEADS_ASSIGN = 'LEADS_ASSIGN',
  DEALS_READ = 'DEALS_READ',
  DEALS_WRITE = 'DEALS_WRITE',

  // Activities & Tasks
  ACTIVITIES_READ = 'ACTIVITIES_READ',
  ACTIVITIES_WRITE = 'ACTIVITIES_WRITE',
  TASKS_READ = 'TASKS_READ',
  TASKS_WRITE = 'TASKS_WRITE',

  // Inventory & Products
  PRODUCTS_READ = 'PRODUCTS_READ',
  PRODUCTS_WRITE = 'PRODUCTS_WRITE',
  INVENTORY_MANAGE = 'INVENTORY_MANAGE',
  STOCK_ADJUST = 'STOCK_ADJUST',

  // Procurement
  SUPPLIERS_READ = 'SUPPLIERS_READ',
  SUPPLIERS_WRITE = 'SUPPLIERS_WRITE',
  PURCHASE_ORDERS_READ = 'PURCHASE_ORDERS_READ',
  PURCHASE_ORDERS_WRITE = 'PURCHASE_ORDERS_WRITE',

  // Sales & Finance
  QUOTES_READ = 'QUOTES_READ',
  QUOTES_WRITE = 'QUOTES_WRITE',
  INVOICES_READ = 'INVOICES_READ',
  INVOICES_WRITE = 'INVOICES_WRITE',
  PAYMENTS_RECORD = 'PAYMENTS_RECORD',
  REPORTS_VIEW = 'REPORTS_VIEW',
}

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  [UserRole.ADMIN]: Object.values(Permission),

  [UserRole.SALES_MANAGER]: [
    Permission.COMPANIES_READ,
    Permission.COMPANIES_WRITE,
    Permission.CONTACTS_READ,
    Permission.CONTACTS_WRITE,
    Permission.LEADS_READ,
    Permission.LEADS_WRITE,
    Permission.LEADS_ASSIGN,
    Permission.DEALS_READ,
    Permission.DEALS_WRITE,
    Permission.ACTIVITIES_READ,
    Permission.ACTIVITIES_WRITE,
    Permission.TASKS_READ,
    Permission.TASKS_WRITE,
    Permission.PRODUCTS_READ,
    Permission.QUOTES_READ,
    Permission.QUOTES_WRITE,
    Permission.INVOICES_READ,
    Permission.REPORTS_VIEW,
  ],

  [UserRole.SALES_REP]: [
    Permission.COMPANIES_READ,
    Permission.COMPANIES_WRITE,
    Permission.CONTACTS_READ,
    Permission.CONTACTS_WRITE,
    Permission.LEADS_READ,
    Permission.LEADS_WRITE,
    Permission.DEALS_READ,
    Permission.DEALS_WRITE,
    Permission.ACTIVITIES_READ,
    Permission.ACTIVITIES_WRITE,
    Permission.TASKS_READ,
    Permission.TASKS_WRITE,
    Permission.PRODUCTS_READ,
    Permission.QUOTES_READ,
    Permission.QUOTES_WRITE,
    Permission.INVOICES_READ,
  ],

  [UserRole.INVENTORY_MANAGER]: [
    Permission.PRODUCTS_READ,
    Permission.PRODUCTS_WRITE,
    Permission.INVENTORY_MANAGE,
    Permission.STOCK_ADJUST,
    Permission.SUPPLIERS_READ,
    Permission.SUPPLIERS_WRITE,
    Permission.PURCHASE_ORDERS_READ,
    Permission.PURCHASE_ORDERS_WRITE,
    Permission.QUOTES_READ,
    Permission.INVOICES_READ,
  ],

  [UserRole.ACCOUNTANT]: [
    Permission.INVOICES_READ,
    Permission.INVOICES_WRITE,
    Permission.PAYMENTS_RECORD,
    Permission.REPORTS_VIEW,
    Permission.COMPANIES_READ,
    Permission.CONTACTS_READ,
    Permission.DEALS_READ,
    Permission.PRODUCTS_READ,
    Permission.QUOTES_READ,
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  const permissions = ROLE_PERMISSIONS[role];
  return permissions ? permissions.includes(permission) : false;
}

export function hasAllPermissions(role: UserRole, permissions: Permission[]): boolean {
  return permissions.every((p) => hasPermission(role, p));
}

export function hasAnyPermission(role: UserRole, permissions: Permission[]): boolean {
  return permissions.some((p) => hasPermission(role, p));
}
