import { Router } from 'express';
import {
  initializeGuestBooking,
  confirmGuestBooking,
  getBookingSession,
  cancelBookingSession,
} from '../controllers/guestBookingController';
import { sanitizeBody, sanitizeQuery, validate } from '../middlewares/validationMiddleware';
import {
  guestBookingInitializeSchema,
  guestBookingConfirmSchema,
  bookingSessionParamsSchema,
} from '../middlewares/validationSchemas';
import { guestBookingRateLimiter } from '../middlewares/rateLimiters';

const router = Router();

/**
 * Guest booking routes (no authentication required)
 */

// Initialize guest booking session
router.post(
  '/events/initialize',
  guestBookingRateLimiter,
  sanitizeBody,
  validate(guestBookingInitializeSchema),
  initializeGuestBooking
);

// Confirm guest booking after payment
router.post(
  '/events/confirm',
  guestBookingRateLimiter,
  sanitizeBody,
  validate(guestBookingConfirmSchema),
  confirmGuestBooking
);

// Get booking session details
router.get(
  '/events/session/:sessionId',
  sanitizeQuery,
  validate(bookingSessionParamsSchema, 'params'),
  getBookingSession
);

// Cancel booking session
router.delete(
  '/events/session/:sessionId',
  guestBookingRateLimiter,
  validate(bookingSessionParamsSchema, 'params'),
  cancelBookingSession
);

export default router;