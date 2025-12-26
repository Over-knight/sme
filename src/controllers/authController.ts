import { Request, Response } from 'express';
import { userService } from '../services/userService';
import { User } from '../models/userModel';
import { UserRole } from '../types/role';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { sendResetEmail, sendVerificationCodeEmail } from '../utils/email';
import { Types, Document as MongooseDocument } from 'mongoose';
import { sendSuccess, sendError } from '../utils/response';
import type { 
  RegisterRequest, 
  LoginRequest,
  AuthenticatedRequest
} from '../types/request';
import { transformUserToProfile, generateTokens, hashPassword, comparePassword } from '../utils/auth';
import mongoose from 'mongoose';

const JWT_SECRET = process.env.JWT_SECRET!;
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET!;

export const register = async (req: Request<Record<string, never>, Record<string, never>, RegisterRequest>, res: Response) => {
  try {
    const { firstName, lastName, email, password } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      sendError(res, 'User with this email already exists', 400);
      return;
    }

    const passwordHash = await hashPassword(password);

    // Generate a 6-digit verification code
    const emailVerificationCode = Math.floor(100000 + Math.random() * 900000).toString();
    const emailVerificationCodeExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    const user = new User({
      firstName,
      lastName,
      email,
      passwordHash,
      isVerified: false,
      emailVerificationCode,
      emailVerificationCodeExpires,
      twoFactorEnabled: false,
    });

    await user.save();

    // Send the code via email
    const emailResult = await sendVerificationCodeEmail(user.email, emailVerificationCode);
    if (!emailResult.success) {
      console.warn('Failed to send verification email during registration:', emailResult.error);
    }

    const userProfile = transformUserToProfile(user);

    sendSuccess(
      res,
      'User registered successfully. Please verify your email to login.',
      { user: userProfile }
    );
  } catch (error) {
    console.error('Register error:', error);
    sendError(res, 'Internal server error', 500);
  }
}

export const login = async (req: Request<Record<string, never>, Record<string, never>, LoginRequest>, res: Response) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    sendError(res, 'Invalid credentials', 400);
    return;
  }

  if (!user.isVerified) {
    sendError(res, 'Please verify your email before logging in', 403);
    return;
  }

  const isMatch = await comparePassword(password, user.passwordHash);
  if (!isMatch) {
    sendError(res, 'Invalid credentials', 400);
    return;
  }

  const { token: accessToken, refreshToken } = generateTokens(user._id.toString());

  const deviceId = req.body.deviceId as string | undefined;
  const userAgent = req.headers['user-agent'] || '';
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip;

  await User.findByIdAndUpdate(user._id, {
    $push: {
      refreshTokens: {
        token: refreshToken,
        deviceId,
        userAgent,
        ip,
        createdAt: new Date(),
        lastUsedAt: new Date(),
      },
    },
    refreshToken,
  });

  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  sendSuccess(res, 'Login successful', {
    accessToken,
    user: {
      id: user._id.toString(),
      name: `${user.firstName} ${user.lastName}`.trim(),
      email: user.email,
      isVerified: user.isVerified,
    },
  });
};

export const logout = async (req: Request, res: Response) => {
  const refreshToken = req.cookies.refreshToken;
  const accessToken = req.headers.authorization?.replace('Bearer ', '');

  if (refreshToken) {
    await User.updateOne(
      { 'refreshTokens.token': refreshToken },
      { $pull: { refreshTokens: { token: refreshToken } } },
    );
    await User.updateOne({ refreshToken }, { $unset: { refreshToken: 1 } });
  } else if (accessToken) {
    try {
      const decoded = jwt.verify(accessToken, JWT_SECRET) as { userId?: string };
      if (decoded?.userId) {
        await User.findByIdAndUpdate(decoded.userId, {
          $set: { refreshTokens: [] },
          $unset: { refreshToken: 1 },
        });
      }
    } catch (tokenError: any) {
      if (tokenError?.name === 'TokenExpiredError') {
        res.clearCookie('refreshToken', {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict',
          path: '/',
        });
        res.clearCookie('token', {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict',
          path: '/',
        });
        sendError(res, 'Token has expired', 401, 'TOKEN_EXPIRED');
        return;
      }
      if (tokenError?.name === 'JsonWebTokenError') {
        sendError(res, 'Invalid token', 401, 'INVALID_TOKEN');
        return;
      }
      sendError(res, 'Unable to process token', 401, 'TOKEN_ERROR');
      return;
    }
  }

  res.clearCookie('refreshToken', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
  });

  res.clearCookie('token', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
  });

  const session = (req as Request & { session?: any }).session;
  if (session) {
    session.destroy((err: any) => {
      if (err) {
        console.error('Error destroying session:', err);
      }
    });
  }

  sendSuccess(res, 'Logged out successfully', {
    loggedOut: true,
    timestamp: new Date().toISOString(),
  });
}

export const logoutAll = async (req: Request, res: Response) => {
  const requester = (req as AuthenticatedRequest).user;
  if (!requester) {
    sendError(res, 'User not authenticated', 401);
    return;
  }

  await User.findByIdAndUpdate(requester._id, {
    $set: { refreshTokens: [] },
    $unset: { refreshToken: 1 },
  });

  res.clearCookie('refreshToken', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
  });

  res.clearCookie('token', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
  });

  const session = (req as Request & { session?: any }).session;
  if (session) {
    session.destroy((err: any) => {
      if (err) {
        console.error('Error destroying session:', err);
      }
    });
  }

  sendSuccess(res, 'Logged out from all devices successfully', {
    loggedOut: true,
    allDevices: true,
    timestamp: new Date().toISOString(),
  });
}

export const refreshToken = async (req: Request, res: Response) => {
  const { refreshToken } = req.cookies;

  if (!refreshToken) {
    sendError(res, 'Refresh token not provided', 400);
    return;
  }

  let decoded;
  try {
    decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET) as { userId: string };
  } catch {
    sendError(res, 'Invalid refresh token', 401);
    return;
  }

  const user = await User.findById(decoded.userId);

  if (!user) {
    sendError(res, 'Invalid refresh token', 400);
    return;
  }

  const tokenMatches = Array.isArray((user as any).refreshTokens)
    ? (user as any).refreshTokens.some((t: any) => t.token === refreshToken)
    : (user as any).refreshToken === refreshToken;

  if (!tokenMatches) {
    sendError(res, 'Invalid refresh token', 400);
    return;
  }

  const payload = { userId: (user._id as Types.ObjectId).toString() };
  const newAccessToken = jwt.sign(payload, JWT_SECRET, { expiresIn: '15m' });
  const newRefreshToken = jwt.sign(payload, JWT_REFRESH_SECRET, { expiresIn: '7d' });

  await User.findByIdAndUpdate(
    user._id,
    {
      $set: {
        'refreshTokens.$[elem].token': newRefreshToken,
        'refreshTokens.$[elem].lastUsedAt': new Date(),
        refreshToken: newRefreshToken,
      },
    },
    {
      arrayFilters: [{ 'elem.token': refreshToken }],
    },
  );

  res.cookie('refreshToken', newRefreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  sendSuccess(res, 'Token refreshed successfully', {
    accessToken: newAccessToken,
  });
}

export const getMe = async (req: Request, res: Response) => {
  const requester = (req as AuthenticatedRequest).user;
  if (!requester) {
    sendError(res, 'User not authenticated', 401);
    return;
  }

  const userFromDb = await User.findById(requester._id).select('-passwordHash');
  if (!userFromDb) {
    sendError(res, 'User not found', 404);
    return;
  }

  sendSuccess(res, 'User profile retrieved successfully', { user: userFromDb });
}

interface ResettableUser extends MongooseDocument {
  email: string;
  passwordHash: string;
  resetPasswordToken?: string;
  resetPasswordExpires?: Date;
  generatePasswordResetToken: () => string;
}

export const forgotPassword = async (req: Request, res: Response) => {
  try {
    const { email } = req.body;

    if (!email) {
      sendError(res, 'Email is required', 400);
      return;
    }

    const user = await User.findOne({ email }) as ResettableUser;
    if (!user) {
      sendError(res, 'No user with that email', 400);
      return;
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    user.resetPasswordToken = crypto.createHash('sha256').update(resetToken).digest('hex');
    user.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();

    const resetUrl = 'https://....';
    await sendResetEmail(user.email, resetUrl);

    sendSuccess(res, 'Password reset link sent to email');
  } catch (error) {
    console.error('ForgetPassword error:', error);
    sendError(res, 'Internal server error', 500);
  }
}

export const resetPassword = async (req: Request, res: Response) => {
  const { token, newPassword } = req.body;

  const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

  const user = (await User.findOne({
    resetPasswordToken: hashedToken,
    resetPasswordExpires: { $gt: new Date() },
  })) as ResettableUser;

  if (!user) {
    sendError(res, 'Invalid or expired token', 400);
    return;
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;

  await user.save();

  sendSuccess(res, 'Password reset successful');
}

export const getProfile = async (req: Request, res: Response) => {
  const requester = (req as AuthenticatedRequest).user;
  if (!requester) {
    sendError(res, 'User not authenticated', 401);
    return;
  }

  const profile = await userService.getUserProfile(req.params.id, requester);

  sendSuccess(res, 'User profile retrieved successfully', { user: profile });
}

export const updateProfile = async (req: Request, res: Response) => {
  const requester = (req as AuthenticatedRequest).user;
  if (!requester) {
    sendError(res, 'Unauthorized: User not authenticated', 401);
    return;
  }

  const updated = await userService.updateUserProfile(req.params.id, req.body, requester);

  sendSuccess(res, 'User profile updated successfully', { user: updated });
}

export const getUsersByRole = async (req: Request, res: Response) => {
  const requester = (req as AuthenticatedRequest).user;
  if (!requester) {
    sendError(res, 'Unauthorized: User not authenticated', 401);
    return;
  }

  const users = await userService.getUsersByRole(req.params.role as UserRole, requester);

  sendSuccess(res, 'Users retrieved successfully', {
    users,
    count: users.length,
    role: req.params.role,
  });
}

export const deactivateUser = async (req: Request, res: Response) => {
  const requester = (req as AuthenticatedRequest).user;
  if (!requester) {
    sendError(res, 'Unauthorized: User not authenticated', 401);
    return;
  }

  const deactivatedUser = await userService.deactivateUser(req.params.id, requester);

  sendSuccess(res, 'User deactivated successfully', { user: deactivatedUser });
}

export const reactivateUser = async (req: Request, res: Response) => {
  const requester = (req as AuthenticatedRequest).user;
  if (!requester) {
    sendError(res, 'Unauthorized: User not authenticated', 401);
    return;
  }

  const user = await userService.reactivateUser(req.params.id, requester);

  sendSuccess(res, 'User reactivated successfully', { user });
}

export const getAllUsers = async (req: Request, res: Response) => {
  const requester = (req as AuthenticatedRequest).user;
  if (!requester) {
    sendError(res, 'Unauthorized: User not authenticated', 401);
    return;
  }

  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 10;
  const role = req.query.role as UserRole;
  const search = req.query.search as string;

  const result = await userService.getAllUsers(requester, page, limit, role, search);

  sendSuccess(res, 'Users retrieved successfully', { data: result });
}

// Email verification endpoint
export const verifyEmail = async (req: Request, res: Response) => {
  if (mongoose.connection.readyState !== 1) {
    return sendError(res, 'Database connection not ready', 503);
  }
  try {
    const { code } = req.query;
    if (!code || typeof code !== 'string') {
      return sendError(res, 'Verification code is required', 400);
    }

    // Find user by emailVerificationCode only (no token)
    const user = await User.findOne({ emailVerificationCode: code });
    if (!user) {
      return sendError(res, 'Invalid or expired verification code', 400);
    }

    // Check if code is expired
    if (!user.emailVerificationCodeExpires || user.emailVerificationCodeExpires < new Date()) {
      return sendError(res, 'Verification code has expired', 400);
    }

    if (user.isVerified) {
      return sendSuccess(res, 'Email already verified', { verified: true });
    }

    user.isVerified = true;
    user.emailVerificationCode = undefined;
    user.emailVerificationCodeExpires = undefined;
    await user.save();

    return sendSuccess(res, 'Email verified successfully', { verified: true });
  } catch (error) {
    console.error('verifyEmail error:', error);
    return sendError(res, 'Internal server error', 500);
  }
};

export const resendVerificationEmail =  async (req: Request, res: Response) => {
  try {
    const { email } = req.body as { email?: string };
    if (!email || typeof email !== 'string') {
      return res.status(400).json({ success: false, message: 'Valid email is required' });
    }

    // Find the user
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Prevent spamming: compute previous sent time from existing expiry (if present).
    // If previous expiry exists, assume previousSentAt = expiry - 10 minutes.
    if (user.emailVerificationCodeExpires) {
      const prevSentAt = new Date(user.emailVerificationCodeExpires.getTime() - 10 * 60 * 1000);
      const secondsSincePrev = (Date.now() - prevSentAt.getTime()) / 1000;
      if (secondsSincePrev < 60) { // require at least 60s between resends
        return res.status(429).json({ success: false, message: 'Please wait before requesting another code' });
      }
    }

    // generate a 6-digit numeric code
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // persist code & expiry on user
    user.emailVerificationCode = code;
    user.emailVerificationCodeExpires = expires;
    user.isVerified = false; // ensure still unverified
    await user.save({ validateBeforeSave: false }); // Skip validation to avoid firstName/lastName issues

    // send the verification email via Mailchimp
    const emailResult = await sendVerificationCodeEmail(email, code);

    // NOTE: Persisting a dedicated lastSent timestamp and applying global rate-limits is recommended.
    return res.status(200).json({ 
      success: true, 
      message: 'Verification code resent', 
      sent: emailResult.success,
      ...(emailResult.preview && { preview: emailResult.preview })
    });
  } catch (err) {
    const errorMessage = (err as Error).message;
    console.error('Resend verification failed:', err);
    return res.status(500).json({ success: false, message: errorMessage });
  }
};
