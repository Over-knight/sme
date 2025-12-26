import { Router } from 'express';
import { getEventSpaceAvailability } from '../controllers/guestBookingController';
import { sanitizeQuery, validate } from '../middlewares/validationMiddleware';
import { eventSpaceAvailabilitySchema } from '../middlewares/validationSchemas';

const router = Router();

/**
 * Space availability routes (no authentication required for guest access)
 */

// Get event space availability
router.get(
  '/events/availability',
  sanitizeQuery,
  validate(eventSpaceAvailabilitySchema, 'query'),
  getEventSpaceAvailability
);

export default router;