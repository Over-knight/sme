import { Document, Types } from 'mongoose';
import { UserRole } from './role';

/**
 * Refresh token interface for multi-device support
 */
export interface RefreshToken {
  token: string;
  deviceId?: string;
  userAgent?: string;
  ip?: string;
  createdAt: Date;
  lastUsedAt?: Date;
}

/**
 * User document interface extending Mongoose Document
 */
export interface IUser extends Document {
  _id: Types.ObjectId;
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
  oauthProvider?: string;
  oauthId?: string;
  isVerified: boolean;
  verificationToken?: string;
  twoFactorEnabled: boolean;
  twoFactorSecret?: string;
  createdAt: Date;
  updatedAt: Date;
  // Legacy single refresh token for backward compatibility
  refreshToken?: string;
  // Multi-device refresh tokens
  refreshTokens?: RefreshToken[];
  role: UserRole;
  isActive: boolean;
  resetPasswordToken?: string;
  resetPasswordExpires?: Date;
  deactivatedAt?: Date;
  deactivatedBy?: Types.ObjectId;
}
