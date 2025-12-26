import { Router } from 'express';
import {
  checkInToSpace,
  checkOutFromSpace,
  getSpaceOccupancy,
  getSpaceUsageAnalytics,
  verifyNFCTag,
  verifyQRCode,
  getUserCheckInHistory,
} from '../controllers/checkInController';
import { authenticate } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validationMiddleware';
import {
  checkInSchema,
  checkOutSchema,
  nfcVerificationSchema,
  qrVerificationSchema,
  usageAnalyticsQuerySchema,
} from '../validators/checkInValidator';

const router = Router();

/**
 * Check-in/Check-out routes
 */

// Check in to a space (requires authentication)
router.post(
  '/check-in/:spaceId',
  authenticate,
  validate(checkInSchema, 'body'),
  checkInToSpace
);

// Check out from a space (requires authentication)
router.post(
  '/check-out/:spaceId',
  authenticate,
  validate(checkOutSchema, 'body'),
  checkOutFromSpace
);

// Get current occupancy for a space (public)
router.get('/spaces/:id/current-occupancy', getSpaceOccupancy);

// Get usage analytics for a space (public)
router.get(
  '/spaces/:id/usage-analytics',
  validate(usageAnalyticsQuerySchema, 'query'),
  getSpaceUsageAnalytics
);

/**
 * NFC integration endpoints
 */

// Verify NFC tag for a space
router.post(
  '/nfc/verify/:spaceId',
  authenticate,
  validate(nfcVerificationSchema, 'body'),
  verifyNFCTag
);

/**
 * QR code integration endpoints
 */

// Verify QR code for a space
router.post(
  '/qr/verify/:spaceId',
  authenticate,
  validate(qrVerificationSchema, 'body'),
  verifyQRCode
);

/**
 * User check-in history
 */

// Get user's check-in history (requires authentication)
router.get('/check-in/history', authenticate, getUserCheckInHistory);

export default router;
