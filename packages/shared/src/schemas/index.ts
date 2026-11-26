import { z } from 'zod';
import {
  UserRole,
  CompanyStatus,
  LeadSource,
  LeadStatus,
  ActivityType,
  TaskStatus,
  TaskPriority,
  ProductCategory,
  StockMovementType,
  PaymentMethod,
} from '../enums';

// -------------------------------------------------------------
// Auth Schemas
// -------------------------------------------------------------
export const LoginSchema = z.object({
  email: z.string().email('Invalid email address').max(255),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
});

export const ForgotPasswordSchema = z.object({
  email: z.string().email('Invalid email address'),
});

export const ResetPasswordSchema = z.object({
  token: z.string().min(1, 'Reset token is required'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
});

export const CreateUserSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().email('Invalid email address').max(255),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
  role: z.nativeEnum(UserRole).default(UserRole.SALES_REP),
  isActive: z.boolean().default(true),
});

export const UpdateUserSchema = CreateUserSchema.partial().omit({ email: true });

// -------------------------------------------------------------
// Company & Contact Schemas
// -------------------------------------------------------------
export const CreateCompanySchema = z.object({
  name: z.string().min(2, 'Company name is required').max(200),
  industry: z.string().max(100).optional(),
  website: z.string().url('Invalid website URL').max(255).optional().or(z.literal('')),
  address: z.string().max(255).optional(),
  city: z.string().max(100).optional(),
  country: z.string().length(2).default('US'),
  status: z.nativeEnum(CompanyStatus).default(CompanyStatus.PROSPECT),
  ownerId: z.string().uuid('Invalid owner ID'),
});

export const UpdateCompanySchema = CreateCompanySchema.partial();

export const CreateContactSchema = z.object({
  firstName: z.string().min(1, 'First name is required').max(100),
  lastName: z.string().min(1, 'Last name is required').max(100),
  email: z.string().email('Invalid email address').max(255),
  phone: z.string().max(50).optional(),
  jobTitle: z.string().max(100).optional(),
  isPrimary: z.boolean().default(false),
  companyId: z.string().uuid('Invalid company ID'),
});

export const UpdateContactSchema = CreateContactSchema.partial().omit({ companyId: true });

// -------------------------------------------------------------
// Lead & Deal Schemas
// -------------------------------------------------------------
export const CreateLeadSchema = z.object({
  title: z.string().min(2, 'Lead title is required').max(200),
  source: z.nativeEnum(LeadSource).default(LeadSource.WEBSITE),
  status: z.nativeEnum(LeadStatus).default(LeadStatus.NEW),
  score: z.number().int().min(0).max(100).default(0),
  contactId: z.string().uuid().optional().nullable(),
  companyId: z.string().uuid().optional().nullable(),
  ownerId: z.string().uuid('Invalid owner ID'),
});

export const UpdateLeadSchema = CreateLeadSchema.partial();

export const ConvertLeadSchema = z.object({
  companyName: z.string().min(2).max(200).optional(),
  contactFirstName: z.string().min(1).max(100).optional(),
  contactLastName: z.string().min(1).max(100).optional(),
  contactEmail: z.string().email().optional(),
  dealTitle: z.string().min(2).max(200),
  dealValue: z.number().nonnegative(),
  stageId: z.string().uuid().optional(),
  expectedCloseDate: z.string().datetime().optional(),
});

export const CreateDealSchema = z.object({
  title: z.string().min(2, 'Deal title is required').max(200),
  value: z.number().nonnegative().default(0),
  currency: z.string().length(3).optional().default('USD'),
  expectedCloseDate: z.string().datetime().optional().nullable(),
  stageId: z.string().uuid('Stage ID required'),
  companyId: z.string().uuid('Company ID required'),
  contactId: z.string().uuid().optional().nullable(),
  ownerId: z.string().uuid('Owner ID required'),
  position: z.number().positive().optional(),
});

export const UpdateDealSchema = CreateDealSchema.partial().extend({
  lostReason: z.string().max(255).optional().nullable(),
  version: z.number().int().positive().optional(),
});

export const MoveDealStageSchema = z.object({
  stageId: z.string().uuid('Target stage ID required'),
  position: z.number().positive('Position must be a positive number').optional(),
  version: z.number().int().positive('Current deal version is required for optimistic concurrency'),
  lostReason: z.string().min(2, 'Lost reason is required when moving to a lost stage').max(255).optional().nullable(),
});

export const CreatePipelineStageSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  order: z.number().int().min(1),
  probability: z.number().int().min(0).max(100).default(0),
  isWon: z.boolean().optional().default(false),
  isLost: z.boolean().optional().default(false),
});

export const UpdatePipelineStageSchema = CreatePipelineStageSchema.partial();

export const ReorderPipelineStagesSchema = z.object({
  stageIds: z.array(z.string().uuid()).min(1),
});

// -------------------------------------------------------------
// Activity & Task Schemas
// -------------------------------------------------------------
export const BaseActivitySchema = z.object({
  type: z.nativeEnum(ActivityType),
  subject: z.string().min(1, 'Subject is required').max(200),
  body: z.string().min(1, 'Body is required'),
  occurredAt: z.string().datetime().optional(),
  leadId: z.string().uuid().optional().nullable(),
  dealId: z.string().uuid().optional().nullable(),
  companyId: z.string().uuid().optional().nullable(),
  contactId: z.string().uuid().optional().nullable(),
});

export const CreateActivitySchema = BaseActivitySchema.refine(
  (data) => !!(data.leadId || data.dealId || data.companyId || data.contactId),
  {
    message: 'At least one related entity (lead, deal, company, or contact) must be provided',
    path: ['companyId'],
  },
);

export const BaseTaskSchema = z.object({
  title: z.string().min(1, 'Title is required').max(200),
  description: z.string().optional().nullable(),
  dueDate: z.string().datetime(),
  status: z.nativeEnum(TaskStatus).default(TaskStatus.PENDING),
  priority: z.nativeEnum(TaskPriority).default(TaskPriority.MEDIUM),
  assigneeId: z.string().uuid('Assignee ID required'),
  leadId: z.string().uuid().optional().nullable(),
  dealId: z.string().uuid().optional().nullable(),
  companyId: z.string().uuid().optional().nullable(),
  contactId: z.string().uuid().optional().nullable(),
});

export const CreateTaskSchema = BaseTaskSchema.refine(
  (data) => !!(data.leadId || data.dealId || data.companyId || data.contactId),
  {
    message: 'At least one related entity (lead, deal, company, or contact) must be provided',
    path: ['companyId'],
  },
);

export const UpdateTaskSchema = BaseTaskSchema.partial();

// -------------------------------------------------------------
// Product & Stock Schemas
// -------------------------------------------------------------
export const CreateProductSchema = z.object({
  sku: z.string().min(2).max(60),
  name: z.string().min(2).max(200),
  category: z.nativeEnum(ProductCategory),
  origin: z.string().max(100).optional().nullable(),
  roastLevel: z.string().max(50).optional().nullable(),
  unitOfMeasure: z.string().max(20).default('kg'),
  unitPrice: z.number().nonnegative(),
  costPrice: z.number().nonnegative(),
  currency: z.string().length(3).default('USD'),
  taxRate: z.number().min(0).max(1).default(0.0),
  reorderLevel: z.number().nonnegative().default(10),
  isActive: z.boolean().default(true),
});

export const UpdateProductSchema = CreateProductSchema.partial().omit({ sku: true });

export const AdjustStockSchema = z.object({
  productId: z.string().uuid(),
  type: z.nativeEnum(StockMovementType),
  quantity: z.number().refine((q) => q !== 0, 'Quantity cannot be zero'),
  note: z.string().max(255).optional(),
});

// -------------------------------------------------------------
// Sales: Quote, Invoice, Payment Schemas
// -------------------------------------------------------------
export const LineItemSchema = z.object({
  productId: z.string().uuid(),
  description: z.string().min(1).max(255),
  quantity: z.number().positive('Quantity must be greater than zero'),
  unitPrice: z.number().nonnegative(),
  discount: z.number().nonnegative().default(0), // Fixed discount amount
  taxRate: z.number().min(0).max(1).default(0),
});

export const CreateQuoteSchema = z.object({
  dealId: z.string().uuid().optional().nullable(),
  companyId: z.string().uuid('Company ID is required'),
  contactId: z.string().uuid().optional().nullable(),
  validUntil: z.string().datetime(),
  currency: z.string().length(3).default('USD'),
  notes: z.string().optional().nullable(),
  items: z.array(LineItemSchema).min(1, 'Quote must have at least one line item'),
});

export const CreateInvoiceSchema = z.object({
  quoteId: z.string().uuid().optional().nullable(),
  dealId: z.string().uuid().optional().nullable(),
  companyId: z.string().uuid('Company ID is required'),
  contactId: z.string().uuid().optional().nullable(),
  dueDate: z.string().datetime(),
  currency: z.string().length(3).default('USD'),
  notes: z.string().optional().nullable(),
  items: z.array(LineItemSchema).min(1, 'Invoice must have at least one line item'),
});

export const RecordPaymentSchema = z.object({
  invoiceId: z.string().uuid('Invoice ID is required'),
  amount: z.number().positive('Payment amount must be positive'),
  currency: z.string().length(3).default('USD'),
  method: z.nativeEnum(PaymentMethod).default(PaymentMethod.BANK_TRANSFER),
  paidAt: z.string().datetime().optional(),
  reference: z.string().max(120).optional().nullable(),
  notes: z.string().optional().nullable(),
});
