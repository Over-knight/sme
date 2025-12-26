/**
 * Type-safe test utilities for assertions and test helpers
 */
import { Response } from 'supertest';
import { UserDocument } from '../../src/models/userModel';
import jwt from 'jsonwebtoken';

/**
 * Type definition for the expected API response structure
 */
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

/**
 * Type guard to check if a response contains an error
 */
export function isErrorResponse(response: Response): response is Response & { body: { error: string } } {
  return response.body && typeof response.body.error === 'string';
}

/**
 * Type guard to check if a response contains success data
 */
export function isSuccessResponse<T>(response: Response): response is Response & { body: { success: boolean, data: T } } {
  return response.body && response.body.success === true && !!response.body.data;
}

/**
 * Generate a valid JWT token for a user (for testing authenticated routes)
 */
export function generateAuthToken(user: UserDocument): string {
  const secret = process.env.JWT_SECRET || 'test-secret';
  
  return jwt.sign(
    { 
      id: user._id,
      email: user.email,
      role: user.role
    },
    secret,
    { expiresIn: '1h' }
  );
}

/**
 * Helper to create auth header with token for requests
 */
export function getAuthHeader(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

/**
 * Type-safe helper to extract expected errors from API responses
 * @returns An object mapping field names to error messages
 */
export function extractValidationErrors(response: Response): Record<string, string> {
  if (!response.body || !response.body.errors || !Array.isArray(response.body.errors)) {
    return {};
  }
  
  const errors: Record<string, string> = {};
  
  for (const error of response.body.errors) {
    if (error.field && error.message) {
      errors[error.field] = error.message;
    }
  }
  
  return errors;
}
