import { z } from 'zod';
import * as schemas from '../schemas';
import * as enums from '../enums';

// -------------------------------------------------------------
// Inferred Schema Types
// -------------------------------------------------------------
export type LoginDto = z.infer<typeof schemas.LoginSchema>;
export type ForgotPasswordDto = z.infer<typeof schemas.ForgotPasswordSchema>;
export type ResetPasswordDto = z.infer<typeof schemas.ResetPasswordSchema>;
export type CreateUserDto = z.infer<typeof schemas.CreateUserSchema>;
export type UpdateUserDto = z.infer<typeof schemas.UpdateUserSchema>;

export type CreateCompanyDto = z.infer<typeof schemas.CreateCompanySchema>;
export type UpdateCompanyDto = z.infer<typeof schemas.UpdateCompanySchema>;

export type CreateContactDto = z.infer<typeof schemas.CreateContactSchema>;
export type UpdateContactDto = z.infer<typeof schemas.UpdateContactSchema>;

export type CreateLeadDto = z.infer<typeof schemas.CreateLeadSchema>;
export type UpdateLeadDto = z.infer<typeof schemas.UpdateLeadSchema>;
export type ConvertLeadDto = z.infer<typeof schemas.ConvertLeadSchema>;

export type CreateDealDto = z.input<typeof schemas.CreateDealSchema>;
export type UpdateDealDto = z.input<typeof schemas.UpdateDealSchema>;
export type MoveDealDto = z.input<typeof schemas.MoveDealStageSchema>;
export type CreatePipelineStageDto = z.input<typeof schemas.CreatePipelineStageSchema>;
export type UpdatePipelineStageDto = z.input<typeof schemas.UpdatePipelineStageSchema>;
export type ReorderPipelineStagesDto = z.input<typeof schemas.ReorderPipelineStagesSchema>;

export type CreateActivityDto = z.infer<typeof schemas.CreateActivitySchema>;
export type CreateTaskDto = z.infer<typeof schemas.CreateTaskSchema>;
export type UpdateTaskDto = z.infer<typeof schemas.UpdateTaskSchema>;

export type CreateProductDto = z.infer<typeof schemas.CreateProductSchema>;
export type UpdateProductDto = z.infer<typeof schemas.UpdateProductSchema>;
export type AdjustStockDto = z.infer<typeof schemas.AdjustStockSchema>;

export type LineItemDto = z.infer<typeof schemas.LineItemSchema>;
export type CreateQuoteDto = z.infer<typeof schemas.CreateQuoteSchema>;
export type CreateInvoiceDto = z.infer<typeof schemas.CreateInvoiceSchema>;
export type RecordPaymentDto = z.infer<typeof schemas.RecordPaymentSchema>;

// -------------------------------------------------------------
// Common API Envelope Types
// -------------------------------------------------------------
export interface ApiResponse<T> {
  data: T;
  meta?: Record<string, any>;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface ApiErrorResponse {
  statusCode: number;
  error: string;
  message: string | string[];
  details?: any[];
  timestamp: string;
  path: string;
}

// -------------------------------------------------------------
// User & Auth Session Types
// -------------------------------------------------------------
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: enums.UserRole;
  isActive: boolean;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number; // in seconds
}

export interface AuthSessionResponse {
  user: AuthUser;
  tokens: AuthTokens;
}
