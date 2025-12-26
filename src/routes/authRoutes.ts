import { Router } from 'express';
import { authenticate } from '../middlewares/authMiddleware';
import { googleAuth, googleCallback } from '../controllers/authGoogle';
import {
  register,
  login,
  logout,
  logoutAll,
  refreshToken,
  getMe,
  forgotPassword,
  resetPassword,
  getProfile,
  updateProfile,
  getUsersByRole,
  deactivateUser,
  reactivateUser,
  getAllUsers,
  verifyEmail,
  resendVerificationEmail
} from '../controllers/authController';
import { authorizeRole } from '../middlewares/roleMiddleware';
import { sanitizeBody, sanitizeQuery, validate } from '../middlewares/validationMiddleware';
import {
  userProfileUpdateSchema,
  userIdSchema,
  paginationSchema,
  roleSchema,
  registerSchema,
  loginSchema,
  logoutSchema,
  passwordResetSchema,
  forgotPasswordSchema,
} from '../middlewares/validationSchemas';
import {
  profileUpdateRateLimiter,
  userListingRateLimiter,
  userDeactivationRateLimiter,
  passwordResetRateLimiter,
  loginRateLimiter,
  registerRateLimiter,
} from '../middlewares/rateLimiters';

const router = Router();

// Email verification route (must be first to avoid global auth middleware)
router.get('/verify-email', sanitizeQuery, verifyEmail);
router.post('/resend-verification', sanitizeBody, resendVerificationEmail);

// Authentication routes
router.post('/register', registerRateLimiter, validate(registerSchema), register);
router.post('/login', loginRateLimiter, validate(loginSchema), login);
router.post('/logout', validate(logoutSchema), sanitizeBody, logout);
router.post('/logout-all', authenticate, validate(logoutSchema), sanitizeBody, logoutAll);
router.post('/refresh-token', refreshToken);

// OAuth routes
router.get('/google', googleAuth);
router.get('/google/callback', googleCallback);

// Password recovery routes
router.post(
  '/forgot-password',
  passwordResetRateLimiter,
  validate(forgotPasswordSchema),
  sanitizeBody,
  forgotPassword,
);
router.post(
  '/reset-password',
  passwordResetRateLimiter,
  validate(passwordResetSchema),
  sanitizeBody,
  resetPassword,
);

// User profile routes
router.get('/me', authenticate, getMe);
router.get('/:id', authenticate, validate(userIdSchema, 'params'), getProfile);
router.put(
  '/:id',
  authenticate,
  validate(userIdSchema, 'params'),
  validate(userProfileUpdateSchema),
  sanitizeBody,
  profileUpdateRateLimiter,
  updateProfile,
);

// Admin routes
router.get(
  '/role/:role',
  authenticate,
  validate(roleSchema, 'params'),
  authorizeRole(['admin', 'super_admin']),
  userListingRateLimiter,
  getUsersByRole,
);
router.delete(
  '/:id',
  authenticate,
  validate(userIdSchema, 'params'),
  authorizeRole(['admin', 'super_admin']),
  userDeactivationRateLimiter,
  deactivateUser,
);
router.patch(
  '/:id/reactivate',
  authenticate,
  validate(userIdSchema, 'params'),
  authorizeRole(['admin', 'super_admin']),
  userDeactivationRateLimiter,
  reactivateUser,
);
router.get(
  '/',
  authenticate,
  validate(paginationSchema, 'query'),
  sanitizeQuery,
  authorizeRole(['admin', 'super_admin']),
  userListingRateLimiter,
  getAllUsers,
);

export default router;
