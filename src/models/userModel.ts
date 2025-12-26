import mongoose, { Document, Schema, Types } from 'mongoose';
import * as role from '../types/role';

export interface IUser extends Document {
  _id: Types.ObjectId;
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
  oauthProvider: string;
  oauthId: string;
  isVerified: boolean;
  verificationToken?: string;
  emailVerificationCode?: string;
  emailVerificationCodeExpires?: Date;
  twoFactorEnabled: boolean;
  twoFactorSecret?: string;
  createdAt: Date;
  updatedAt: Date;
  // Legacy single refresh token
  refreshToken?: string;
  // Multi-device refresh tokens
  refreshTokens?: Array<{
    token: string;
    deviceId?: string;
    userAgent?: string;
    ip?: string;
    createdAt: Date;
    lastUsedAt?: Date;
  }>;
  role: role.UserRole;
  isActive: boolean;
  resetPasswordToken?: string;
  resetPasswordExpires?: Date;
  deactivatedAt?: Date;
  deactivatedBy?: Types.ObjectId;
  credits?: number;
  creditHistory?: Array<{
    amount: number;
    type: 'earned' | 'spent' | 'refunded' | 'bonus';
    description: string;
    bookingId?: Types.ObjectId;
    createdAt: Date;
  }>;
}

// Alias used by tests for clarity: UserDocument === IUser
export type UserDocument = IUser;

const userSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, unique: true, trim: true },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
    oauthProvider: String,
    oauthId: String,
    isVerified: { type: Boolean, default: false },
    verificationToken: { type: String },
    emailVerificationCode: { type: String },
    emailVerificationCodeExpires: { type: Date },
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorSecret: { type: String },
    // Keep legacy single-token field for backward compatibility/migration
    refreshToken: { type: String },
    // New: array of refresh tokens for multi-device support
    refreshTokens: [
      {
        token: { type: String, required: true },
        deviceId: { type: String },
        userAgent: { type: String },
        ip: { type: String },
        createdAt: { type: Date, default: Date.now },
        lastUsedAt: { type: Date, default: Date.now },
      },
    ],
    role: { type: String, enum: ['guest', 'member', 'admin', 'super_admin'], default: 'member' },
    isActive: { type: Boolean, default: true },
    resetPasswordToken: { type: String },
    resetPasswordExpires: { type: Date },
    deactivatedAt: { type: Date },
    deactivatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    credits: { type: Number, default: 0 },
    creditHistory: [
      new Schema(
        {
          amount: { type: Number, required: true },
          type: { type: String, enum: ['earned', 'spent', 'refunded', 'bonus'], required: true },
          description: { type: String, required: true },
          bookingId: { type: Schema.Types.ObjectId, ref: 'CoworkingBooking' },
          createdAt: { type: Date, default: Date.now },
        },
        { _id: false }
      ),
    ],
  },
  { timestamps: true },
);

userSchema.index({ role: 1, isActive: 1 });
userSchema.index({ isActive: 1 });
userSchema.index({ createdAt: -1 });

export const User = mongoose.model<IUser>('User', userSchema);
