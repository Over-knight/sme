import { Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import type {
  ValidatableProperty,
  ErrorResponse,
  ValidationErrorDetail,
} from '../types/validation';

const VALIDATION_ERROR_CODE = 'VALIDATION_ERROR' as const;
const INVALID_ID_CODE = 'INVALID_ID' as const;
const INVALID_PAGE_CODE = 'INVALID_PAGE' as const;
const INVALID_LIMIT_CODE = 'INVALID_LIMIT' as const;

/**
 * Generic validation middleware for request data validation
 */
export const validate = (schema: Joi.Schema, property: ValidatableProperty = 'body') => {
  return (req: Request, res: Response, next: NextFunction): void => {
    // Check if the property exists on the request
    if (!req[property]) {
      const errorResponse: ErrorResponse = {
        success: false,
        message: `Request ${property} is required`,
        code: VALIDATION_ERROR_CODE,
      };
      res.status(400).json(errorResponse);
      return;
    }

    const { error, value } = schema.validate(req[property], {
      abortEarly: false,
      stripUnknown: true,
      allowUnknown: false,
    });

    if (error) {
      const validationErrors: ValidationErrorDetail[] = error.details.map((detail: Joi.ValidationErrorItem) => ({
        field: detail.path.join('.'),
        message: detail.message,
      }));

      // Create a user-friendly message summarizing validation errors so tests
      // that assert on message substrings (e.g., 'future', 'after start time')
      // can rely on it.
      const combinedMessage = validationErrors.map((e) => e.message).join('; ');

      const errorResponse: ErrorResponse = {
        success: false,
        message: combinedMessage || 'Validation failed',
        code: VALIDATION_ERROR_CODE,
        errors: validationErrors,
      };
      res.status(400).json(errorResponse);
      return;
    }

  // Replace the request property with validated data
  try {
    // Only assign if property is writable (handles supertest mock req objects)
    if (property === 'body' || Object.getOwnPropertyDescriptor(req, property)?.writable) {
      (req as any)[property] = value;
    }
    next();
  } catch (error) {
    // If error occurs during assignment, continue anyway
    console.warn(`Could not assign validated data to req.${property}`, error);
    next();
  }
  };
};

/**
 * Input sanitization function to prevent XSS and injection attacks
 */
export const sanitizeInput = (input: string): string => {
  return input
    .trim()
    .replace(/[<>]/g, '') // Remove potential HTML tags
    .replace(/javascript:/gi, '') // Remove javascript: protocol
    .replace(/on\w+=/gi, '') // Remove event handlers
    .replace(/data:/gi, ''); // Remove data: protocol
};

/**
 * Sanitize request body middleware
 */
export const sanitizeBody = (req: Request, _res: Response, next: NextFunction): void => {
  if (req.body && typeof req.body === 'object') {
    Object.keys(req.body).forEach((key) => {
      if (typeof req.body[key] === 'string') {
        req.body[key] = sanitizeInput(req.body[key]);
      }
    });
  }
  next();
};

/**
 * Sanitize query parameters middleware
 */
export const sanitizeQuery = (req: Request, _res: Response, next: NextFunction): void => {
  if (req.query && typeof req.query === 'object') {
    Object.keys(req.query).forEach((key) => {
      if (typeof req.query[key] === 'string') {
        req.query[key] = sanitizeInput(req.query[key] as string);
      }
    });
  }
  next();
};

/**
 * Validate ObjectId format middleware
 */
export const validateObjectId = (req: Request, res: Response, next: NextFunction): void => {
  const { id } = req.params;

  if (id && !/^[0-9a-fA-F]{24}$/.test(id)) {
    const errorResponse: ErrorResponse = {
      success: false,
      message: 'Invalid ID format',
      code: INVALID_ID_CODE,
    };
    res.status(400).json(errorResponse);
    return;
  }

  next();
};

/**
 * Validate pagination parameters middleware
 */
export const validatePagination = (req: Request, res: Response, next: NextFunction): void => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 10;

  if (page < 1) {
    const errorResponse: ErrorResponse = {
      success: false,
      message: 'Page number must be greater than 0',
      code: INVALID_PAGE_CODE,
    };
    res.status(400).json(errorResponse);
    return;
  }

  if (limit < 1 || limit > 50) {
    const errorResponse: ErrorResponse = {
      success: false,
      message: 'Limit must be between 1 and 50',
      code: INVALID_LIMIT_CODE,
    };
    res.status(400).json(errorResponse);
    return;
  }

  next();
};

/**
 * Validation utilities for email, name, and role formats
 */
export const isValidEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

export const isValidName = (name: string): boolean => {
  return name.trim().length >= 2 && name.trim().length <= 50;
};

export const isValidRole = (role: string): boolean => {
  const validRoles = ['member', 'admin', 'super_admin'];
  return validRoles.includes(role);
};
