import dotenv from 'dotenv';
dotenv.config();
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User, IUser } from '../models/userModel';
import type { ErrorResponse } from '../types/validation';

const JWT_SECRET = process.env.JWT_SECRET!;
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET must be defined in environment variables');
}

/**
 * JWT payload interface with minimal required fields
 */
interface JwtUserPayload {
  userId: string;
  iat?: number;
  exp?: number;
}

/**
 * Authentication options interface
 */
interface AuthOptions {
  optional?: boolean;
}

/**
 * Extended request interface with user property
 */
interface AuthenticatedRequest extends Request {
  user?: IUser;
}

/**
 * Main authentication middleware
 */
export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    let token: string | undefined;
    const authHeader = req.headers.authorization;

    if (authHeader?.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    } else if (req.cookies?.token) {
      token = req.cookies.token;
    }

    if (!token) {
      const errorResponse: ErrorResponse = {
        success: false,
        message: 'Unauthorized: No token provided',
        code: 'NO_TOKEN',
      };
      res.status(401).json(errorResponse);
      return;
    }

    const decoded = jwt.verify(token, JWT_SECRET) as JwtUserPayload;
    const user = await User.findById(decoded.userId);

    if (!user || !user.isActive) {
      const errorResponse: ErrorResponse = {
        success: false,
        message: 'Unauthorized: User not found or inactive',
        code: 'USER_NOT_FOUND_OR_INACTIVE',
      };
      res.status(401).json(errorResponse);
      return;
    }

    (req as AuthenticatedRequest).user = user;
    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      const errorResponse: ErrorResponse = {
        success: false,
        message: 'Unauthorized: Token expired',
        code: 'TOKEN_EXPIRED',
      };
      res.status(401).json(errorResponse);
      return;
    }
    
    const errorResponse: ErrorResponse = {
      success: false,
      message: 'Unauthorized: Invalid token',
      code: 'INVALID_TOKEN',
    };
    res.status(401).json(errorResponse);
    return;
  }
};

/**
 * Optional authentication middleware - doesn't throw errors if no token
 */
export const optionalAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    let token: string | undefined;
    const authHeader = req.headers.authorization;

    if (authHeader?.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    } else if (req.cookies?.token) {
      token = req.cookies.token;
    }

    if (!token) {
      next();
      return;
    }

    const decoded = jwt.verify(token, JWT_SECRET) as JwtUserPayload;
    const user = await User.findById(decoded.userId);

    if (user?.isActive) {
      (req as AuthenticatedRequest).user = user;
    }

    next();
  } catch {
    // Silently fail for optional auth
    next();
  }
};

/**
 * Configurable auth middleware factory
 */
export const authMiddleware = (options: AuthOptions = {}) => {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (options.optional) {
      return optionalAuth(req, res, next);
    }
    return authenticate(req, res, next);
  };
};

export default authenticate;
