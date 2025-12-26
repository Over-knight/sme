/**
 * Validation error details interface
 */
export interface ValidationErrorDetail {
  field: string;
  message: string;
}

/**
 * Standard error response interface
 */
export interface ErrorResponse {
  success: false;
  message: string;
  code: string;
  errors?: ValidationErrorDetail[];
}

/**
 * Standard success response interface
 */
export interface SuccessResponse<T = unknown> {
  success: true;
  data?: T;
  message?: string;
}

/**
 * Request properties that can be validated
 */
export type ValidatableProperty = 'body' | 'query' | 'params';

/**
 * Sanitization result type
 */
export type SanitizedInput = string | Record<string, unknown>;
