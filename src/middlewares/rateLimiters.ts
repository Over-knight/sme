import rateLimit from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';
import { getRedisClient, disconnectRedis } from '../config/redis';
import { Request } from 'express';
import { IUser } from '../models/userModel';

// Force memory store for all rate limiters during testing
// const isTestEnv = true;
const isTestEnv = process.env.NODE_ENV === "test"

// Use centralized Redis client
const getRedisClientForRateLimit = () => {
  return getRedisClient();
};

export const closeRedis = async () => {
  await disconnectRedis();
};

const getStore = (prefix: string) => {
  if (isTestEnv) {
    return undefined; // Use memory store for tests
  }
  const redisClient = getRedisClientForRateLimit();
  if (!redisClient) {
    return undefined; // Fallback to memory store if Redis is not available
  }
  return new RedisStore({
    sendCommand: (...args: any[]) => (redisClient as any).call(...args),
    // Use a unique prefix per limiter to avoid ERR_ERL_DOUBLE_COUNT when multiple
    // limiters are applied to the same request with the same backing store
    prefix,
  });
};

// Rate limiter for login: 5 attempts per 15 minutes per IP (relaxed in test)
export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isTestEnv ? 10000 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  store: getStore('rl:login:'),
  message: {
    success: false,
    message: 'Too many login attempts. Please try again later.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
  handler: (_req, res, _next, options) => {
    res.set('Retry-After', String(Math.ceil(options.windowMs / 1000)));
    (res.status as any)(options.statusCode).json(options.message);
  },
});

// Rate limiter for register: 3 attempts per hour per IP (relaxed in test)
export const registerRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: isTestEnv ? 10000 : 3,
  standardHeaders: true,
  legacyHeaders: false,
  store: getStore('rl:register:'),
  message: {
    success: false,
    message: 'Too many registration attempts. Please try again later.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
  handler: (_req, res, _next, options) => {
    res.set('Retry-After', String(Math.ceil(options.windowMs / 1000)));
    (res.status as any)(options.statusCode).json(options.message);
  },
});

// Rate limiter for profile updates: 10 per minute per user
export const profileUpdateRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: isTestEnv ? 10000 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  store: getStore('rl:profile-update:'),
  keyGenerator: (req: any) => {
    const userId = (req as Request & { user?: IUser }).user?._id ? String(req.user._id) : undefined;
    const ipAddress = req.ip || req.socket?.remoteAddress || 'unknown';
    return userId ? `profile_update_${userId}` : String(ipAddress);
  },
  message: {
    success: false,
    message: 'Too many profile update attempts. Please try again later.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
  handler: (_req, res, _next, options) => {
    res.set('Retry-After', String(Math.ceil(options.windowMs / 1000)));
    (res.status as any)(options.statusCode).json(options.message);
  },
});

// Rate limiter for user listing: 100 per minute per admin
export const userListingRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: isTestEnv ? 10000 : 100,
  standardHeaders: true,
  legacyHeaders: false,
  store: getStore('rl:user-listing:'),
  keyGenerator: (req: any) => {
    const userId = (req as Request & { user?: IUser }).user?._id ? String(req.user._id) : undefined;
    const ipAddress = req.ip || req.socket?.remoteAddress || 'unknown';
    return userId ? `user_listing_${userId}` : String(ipAddress);
  },
  message: {
    success: false,
    message: 'Too many user listing requests. Please try again later.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
  handler: (_req, res, _next, options) => {
    res.set('Retry-After', String(Math.ceil(options.windowMs / 1000)));
    (res.status as any)(options.statusCode).json(options.message);
  },
});

// Rate limiter for user deactivation: 5 per minute per admin
export const userDeactivationRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: isTestEnv ? 10000 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  store: getStore('rl:user-deactivation:'),
  keyGenerator: (req: any) => {
    const userId = (req as Request & { user?: IUser }).user?._id ? String(req.user._id) : undefined;
    const ipAddress = req.ip || req.socket?.remoteAddress || 'unknown';
    return userId ? `user_deactivation_${userId}` : String(ipAddress);
  },
  message: {
    success: false,
    message: 'Too many user deactivation attempts. Please try again later.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
  handler: (_req, res, _next, options) => {
    res.set('Retry-After', String(Math.ceil(options.windowMs / 1000)));
    (res.status as any)(options.statusCode).json(options.message);
  },
});

// Rate limiter for password reset: 3 per hour per IP
export const passwordResetRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: isTestEnv ? 10000 : 3,
  standardHeaders: true,
  legacyHeaders: false,
  store: getStore('rl:password-reset:'),
  message: {
    success: false,
    message: 'Too many password reset attempts. Please try again later.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
  handler: (_req, res, _next, options) => {
    res.set('Retry-After', String(Math.ceil(options.windowMs / 1000)));
    (res.status as any)(options.statusCode).json(options.message);
  },
});

// Rate limiter for general API requests: 1000 per hour per IP
export const generalApiRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: isTestEnv ? 10000 : 1000,
  standardHeaders: true,
  legacyHeaders: false,
  store: getStore('rl:general:'),
  message: {
    success: false,
    message: 'Too many API requests. Please try again later.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
  handler: (_req, res, _next, options) => {
    res.set('Retry-After', String(Math.ceil(options.windowMs / 1000)));
    (res.status as any)(options.statusCode).json(options.message);
  },
});

// Rate limiter for guest booking: 10 attempts per hour per IP
export const guestBookingRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: isTestEnv ? 10000 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  store: getStore('rl:guest-booking:'),
  message: {
    success: false,
    message: 'Too many booking attempts. Please try again later.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
  handler: (_req, res, _next, options) => {
    res.set('Retry-After', String(Math.ceil(options.windowMs / 1000)));
    (res.status as any)(options.statusCode).json(options.message);
  },
});
