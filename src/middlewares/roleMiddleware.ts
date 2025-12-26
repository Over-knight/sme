import { Request, Response, NextFunction } from 'express';
import { IUser } from '../models/userModel';
import * as role from '../types/role';
import type { ErrorResponse } from '../types/validation';

/**
 * Extended request interface with user property
 */
interface AuthenticatedRequest extends Request {
  user?: IUser;
}

/**
 * Authorization middleware to check user roles
 */
export const authorizeRole = (roles: typeof role.UserRole[keyof typeof role.UserRole][]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      const authenticatedReq = req as AuthenticatedRequest;
      const user = authenticatedReq.user;

      if (!user) {
        const errorResponse: ErrorResponse = {
          success: false,
          message: 'Unauthorized: User not authenticated',
          code: 'UNAUTHORIZED',
        };
        res.status(401).json(errorResponse);
        return;
      }

      if (!user.role) {
        const errorResponse: ErrorResponse = {
          success: false,
          message: 'Forbidden: User role not defined',
          code: 'ROLE_NOT_DEFINED',
        };
        res.status(403).json(errorResponse);
        return;
      }

      if (!roles.includes(user.role)) {
        const errorResponse: ErrorResponse = {
          success: false,
          message: 'Forbidden: Insufficient privileges',
          code: 'INSUFFICIENT_PRIVILEGES',
        };
        res.status(403).json(errorResponse);
        return;
      }

      next();
    } catch (error) {
      console.error('Role authorization error:', error);
      const errorResponse: ErrorResponse = {
        success: false,
        message: 'Internal server error during authorization',
        code: 'AUTHORIZATION_ERROR',
      };
      res.status(500).json(errorResponse);
      return;
    }
  };
};

/**
 * Require a specific role
 */
export const requireRole = (roleValue: typeof role.UserRole[keyof typeof role.UserRole]) => {
  return authorizeRole([roleValue]);
};

/**
 * Require admin or super admin role
 */
export const requireAdmin = () => {
  return authorizeRole([role.UserRole.ADMIN, role.UserRole.SUPER_ADMIN]);
};

/**
 * Require super admin role
 */
export const requireSuperAdmin = () => {
  return authorizeRole([role.UserRole.SUPER_ADMIN]);
};
