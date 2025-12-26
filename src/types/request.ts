import { Request } from 'express';
import { IUser } from '../models/userModel';

/**
 * Extended request interface with user property for authenticated routes
 */
export interface AuthenticatedRequest extends Request {
  user?: IUser; // Made optional to work with middleware
}

/**
 * Request with OAuth session data
 */
export interface RequestWithSession extends Request {
  session: Request['session'] & {
    codeVerifier?: string;
    oauthState?: string;
  };
}

/**
 * User registration request body
 */
export interface RegisterRequest {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

/**
 * User login request body
 */
export interface LoginRequest {
  email: string;
  password: string;
  deviceId?: string;
}

/**
 * Password reset request body
 */
export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}

/**
 * Forgot password request body
 */
export interface ForgotPasswordRequest {
  email: string;
}

/**
 * User profile response interface
 */
export interface UserProfileResponse {
  id: string;
  name: string;
  email: string;
  role: string;
  isVerified: boolean;
  twoFactorEnabled: boolean;
  createdAt: Date;
}

/**
 * Token response interface
 */
export interface TokenResponse {
  token: string;
  refreshToken: string;
  user: UserProfileResponse;
}

/**
 * Error with status code interface
 */
export interface ErrorWithStatus extends Error {
  statusCode?: number;
  code?: string;
}
