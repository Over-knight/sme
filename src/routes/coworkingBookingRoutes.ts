
import { Router } from 'express';
import { 
  createCoworkingBooking, 
  getMyBookings, 
  cancelBooking, 
  getBookingStats,
  getUserCredits,
  getBookingCost
} from '../controllers/coworkingBookingController';
import { authMiddleware } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validationMiddleware';
import { 
  coworkingBookingCreateSchema, 
  coworkingBookingCancelSchema, 
  coworkingBookingIdSchema,
  paginationSchema 
} from '../middlewares/validationSchemas';

const router = Router();

// All routes require authentication
router.use(authMiddleware);

// POST /api/bookings/coworking - Create coworking booking
router.post('/coworking', 
  validate(coworkingBookingCreateSchema),
  createCoworkingBooking
);

// GET /api/bookings/my-bookings - Get user's bookings with pagination and filtering
router.get('/my-bookings', 
  validate(paginationSchema, 'query'),
  getMyBookings
);

// GET /api/bookings/stats - Get user's booking statistics
router.get('/stats', getBookingStats);

// GET /api/bookings/credits - Get user's credit balance and history
router.get('/credits', getUserCredits);

// GET /api/bookings/cost - Get booking cost information
router.get('/cost', getBookingCost);

// PATCH /api/bookings/{id}/cancel - Cancel a booking
router.patch('/:id/cancel', 
  validate(coworkingBookingIdSchema, 'params'),
  validate(coworkingBookingCancelSchema),
  cancelBooking
);

export default router;
