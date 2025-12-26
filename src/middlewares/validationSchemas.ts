import Joi from 'joi';

/**
 * Guest booking validation schemas
 */
export const guestBookingInitializeSchema = Joi.object({
  spaceId: Joi.string().hex().length(24).required(),
  startTime: Joi.date().iso().greater('now').required(),
  endTime: Joi.date().iso().greater(Joi.ref('startTime')).required(),
  guestInfo: Joi.object({
    name: Joi.string().min(1).max(100).trim().required(),
    email: Joi.string().email().lowercase().required(),
    phone: Joi.string().pattern(/^[+]?[1-9][\d]{0,15}$/).required(),
  }).required(),
});

export const guestBookingConfirmSchema = Joi.object({
  sessionId: Joi.string().uuid().required(),
  paymentIntentId: Joi.string().min(1).required(),
  idempotencyKey: Joi.string().min(1).required(),
});

export const eventSpaceAvailabilitySchema = Joi.object({
  spaceId: Joi.string().hex().length(24).optional(),
  startTime: Joi.date().iso().optional(),
  endTime: Joi.date().iso().greater(Joi.ref('startTime')).optional(),
  date: Joi.date().iso().optional(),
}).and('spaceId', 'startTime', 'endTime'); // All three required together

export const bookingSessionParamsSchema = Joi.object({
  sessionId: Joi.string().uuid().required(),
});

export const registerSchema = Joi.object({
  firstName: Joi.string().min(2).max(50).required(),
  lastName: Joi.string().min(2).max(50).required(),
  email: Joi.string().email().required(),
  password: Joi.string().min(8).required(),
});

export const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required(),
});

export const userProfileUpdateSchema = Joi.object({
  firstName: Joi.string().min(2).max(50),
  lastName: Joi.string().min(2).max(50),
  email: Joi.string().email(),
});

export const userIdSchema = Joi.object({
  id: Joi.string().hex().length(24).required(),
});

export const paginationSchema = Joi.object({
  page: Joi.number().integer().min(1),
  limit: Joi.number().integer().min(1).max(100),
});

export const roleSchema = Joi.object({
  role: Joi.string().valid('user', 'admin', 'super_admin').required(),
});

export const logoutSchema = Joi.object({});

export const passwordResetSchema = Joi.object({
  token: Joi.string().required(),
  newPassword: Joi.string().min(8).required(),
});

export const forgotPasswordSchema = Joi.object({
  email: Joi.string().email().required(),
});

// Booking validation schemas
export const contactInfoSchema = Joi.object({
  name: Joi.string().min(2).max(100).required().messages({
    'string.min': 'Contact name must be at least 2 characters long',
    'string.max': 'Contact name cannot exceed 100 characters',
    'any.required': 'Contact name is required',
  }),
  email: Joi.string().email().required().messages({
    'string.email': 'Please provide a valid email address',
    'any.required': 'Contact email is required',
  }),
  phone: Joi.string().pattern(/^[+]?[1-9][\d]{0,15}$/).required().messages({
    'string.pattern.base': 'Please provide a valid phone number',
    'any.required': 'Contact phone is required',
  }),
});

export const bookingCreateSchema = Joi.object({
  spaceId: Joi.string().hex().length(24).required().messages({
    'string.hex': 'Space ID must be a valid MongoDB ObjectId',
    'string.length': 'Space ID must be 24 characters long',
    'any.required': 'Space ID is required',
  }),
  userId: Joi.string().hex().length(24).optional().messages({
    'string.hex': 'User ID must be a valid MongoDB ObjectId',
    'string.length': 'User ID must be 24 characters long',
  }),
  startTime: Joi.date().iso().greater('now').required().messages({
    'date.greater': 'Start time must be in the future',
    'date.iso': 'Start time must be a valid ISO date',
    'any.required': 'Start time is required',
  }),
  endTime: Joi.date().iso().greater(Joi.ref('startTime')).required().messages({
    'date.greater': 'End time must be after start time',
    'date.iso': 'End time must be a valid ISO date',
    'any.required': 'End time is required',
  }),
  contactInfo: contactInfoSchema.required().messages({
    'any.required': 'Contact information is required',
  }),
}).custom((value, helpers) => {
  // Custom validation for minimum duration
  const startTime = new Date(value.startTime);
  const endTime = new Date(value.endTime);
  const durationMs = endTime.getTime() - startTime.getTime();
  const durationHours = durationMs / (1000 * 60 * 60);

  if (durationHours < 0.5) { // Minimum 30 minutes
    return helpers.error('custom.minDuration', { duration: durationHours });
  }

  if (durationHours > 24 * 30) { // Maximum 30 days
    return helpers.error('custom.maxDuration', { duration: durationHours });
  }

  return value;
}).messages({
  'custom.minDuration': 'Booking duration must be at least 30 minutes',
  'custom.maxDuration': 'Booking duration cannot exceed 30 days',
});

export const bookingUpdateSchema = Joi.object({
  startTime: Joi.date().iso().greater('now').optional().messages({
    'date.greater': 'Start time must be in the future',
    'date.iso': 'Start time must be a valid ISO date',
  }),
  endTime: Joi.date().iso().optional().messages({
    'date.iso': 'End time must be a valid ISO date',
  }),
  contactInfo: contactInfoSchema.optional(),
  status: Joi.string().valid('pending', 'confirmed', 'cancelled', 'completed').optional().messages({
    'any.only': 'Status must be one of: pending, confirmed, cancelled, completed',
  }),
}).custom((value, helpers) => {
  // If both startTime and endTime are provided, validate duration
  if (value.startTime && value.endTime) {
    const startTime = new Date(value.startTime);
    const endTime = new Date(value.endTime);
    const durationMs = endTime.getTime() - startTime.getTime();
    const durationHours = durationMs / (1000 * 60 * 60);

    if (durationMs <= 0) {
      return helpers.error('custom.invalidDuration');
    }

    if (durationHours < 0.5) {
      return helpers.error('custom.minDuration', { duration: durationHours });
    }

    if (durationHours > 24 * 30) {
      return helpers.error('custom.maxDuration', { duration: durationHours });
    }
  }

  return value;
}).messages({
  'custom.invalidDuration': 'End time must be after start time',
  'custom.minDuration': 'Booking duration must be at least 30 minutes',
  'custom.maxDuration': 'Booking duration cannot exceed 30 days',
});

export const bookingIdSchema = Joi.object({
  id: Joi.string().hex().length(24).required().messages({
    'string.hex': 'Booking ID must be a valid MongoDB ObjectId',
    'string.length': 'Booking ID must be 24 characters long',
    'any.required': 'Booking ID is required',
  }),
});

export const spaceIdSchema = Joi.object({
  spaceId: Joi.string().hex().length(24).required().messages({
    'string.hex': 'Space ID must be a valid MongoDB ObjectId',
    'string.length': 'Space ID must be 24 characters long',
    'any.required': 'Space ID is required',
  }),
});

export const availabilitySearchSchema = Joi.object({
  spaceId: Joi.string().hex().length(24).optional().messages({
    'string.hex': 'Space ID must be a valid MongoDB ObjectId',
    'string.length': 'Space ID must be 24 characters long',
  }),
  spaceType: Joi.string().valid('coworking', 'event', 'boardroom').optional().messages({
    'any.only': 'Space type must be one of: coworking, event, boardroom',
  }),
  startDate: Joi.date().iso().greater('now').required().messages({
    'date.greater': 'Start date must be in the future',
    'date.iso': 'Start date must be a valid ISO date',
    'any.required': 'Start date is required',
  }),
  endDate: Joi.date().iso().greater(Joi.ref('startDate')).required().messages({
    'date.greater': 'End date must be after start date',
    'date.iso': 'End date must be a valid ISO date',
    'any.required': 'End date is required',
  }),
  duration: Joi.number().min(0.5).max(24).optional().messages({
    'number.min': 'Duration must be at least 0.5 hours',
    'number.max': 'Duration cannot exceed 24 hours',
  }),
  capacity: Joi.number().integer().min(1).max(1000).optional().messages({
    'number.integer': 'Capacity must be an integer',
    'number.min': 'Capacity must be at least 1',
    'number.max': 'Capacity cannot exceed 1000',
  }),
  includeBuffer: Joi.boolean().optional(),
}).custom((value, helpers) => {
  // Validate date range doesn't exceed 90 days
  const startDate = new Date(value.startDate);
  const endDate = new Date(value.endDate);
  const daysDiff = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));

  if (daysDiff > 90) {
    return helpers.error('custom.maxDateRange', { days: daysDiff });
  }

  return value;
}).messages({
  'custom.maxDateRange': 'Date range cannot exceed 90 days',
});

export const spaceCreateSchema = Joi.object({
  name: Joi.string().min(2).max(100).required().messages({
    'string.min': 'Space name must be at least 2 characters long',
    'string.max': 'Space name cannot exceed 100 characters',
    'any.required': 'Space name is required',
  }),
  type: Joi.string().valid('coworking', 'event', 'boardroom').required().messages({
    'any.only': 'Space type must be one of: coworking, event, boardroom',
    'any.required': 'Space type is required',
  }),
  capacity: Joi.number().integer().min(1).max(1000).required().messages({
    'number.integer': 'Capacity must be an integer',
    'number.min': 'Capacity must be at least 1',
    'number.max': 'Capacity cannot exceed 1000',
    'any.required': 'Capacity is required',
  }),
  hourly_rate: Joi.number().min(0).required().messages({
    'number.min': 'Hourly rate cannot be negative',
    'any.required': 'Hourly rate is required',
  }),
  daily_rate: Joi.number().min(0).optional().messages({
    'number.min': 'Daily rate cannot be negative',
  }),
  monthly_rate: Joi.number().min(0).optional().messages({
    'number.min': 'Monthly rate cannot be negative',
  }),
  features: Joi.array().items(Joi.string().min(1).max(100)).optional().messages({
    'array.items': 'Each feature must be a non-empty string with maximum 100 characters',
  }),
  status: Joi.string().valid('available', 'unavailable', 'maintenance').optional().messages({
    'any.only': 'Status must be one of: available, unavailable, maintenance',
  }),
});

// Coworking booking validation schemas
export const coworkingBookingCreateSchema = Joi.object({
  bookingType: Joi.string().valid('day_pass', 'monthly').required().messages({
    'any.only': 'Booking type must be either "day_pass" or "monthly"',
    'any.required': 'Booking type is required',
  }),
  date: Joi.date().iso().greater('now').required().messages({
    'date.greater': 'Booking date must be in the future',
    'date.iso': 'Booking date must be a valid ISO date',
    'any.required': 'Booking date is required',
  }),
  month: Joi.when('bookingType', {
    is: 'monthly',
    then: Joi.number().integer().min(1).max(12).required().messages({
      'number.min': 'Month must be between 1 and 12',
      'number.max': 'Month must be between 1 and 12',
      'any.required': 'Month is required for monthly bookings',
    }),
    otherwise: Joi.forbidden(),
  }),
  year: Joi.when('bookingType', {
    is: 'monthly',
    then: Joi.number().integer().min(new Date().getFullYear()).max(new Date().getFullYear() + 1).required().messages({
      'number.min': 'Year must be current year or next year',
      'number.max': 'Year cannot be more than 1 year in the future',
      'any.required': 'Year is required for monthly bookings',
    }),
    otherwise: Joi.forbidden(),
  }),
  paymentIntentId: Joi.string().min(1).optional().messages({
    'string.min': 'Payment intent ID cannot be empty',
  }),
  useCredits: Joi.boolean().optional().messages({
    'boolean.base': 'Use credits must be a boolean value',
  }),
}).custom((value, helpers) => {
  // Additional validation for monthly bookings
  if (value.bookingType === 'monthly') {
    const now = new Date();
    const bookingDate = new Date(value.date);
    const bookingMonth = value.month;
    const bookingYear = value.year;
    
    // Check if the booking date matches the month/year
    if (bookingDate.getMonth() + 1 !== bookingMonth || bookingDate.getFullYear() !== bookingYear) {
      return helpers.error('custom.dateMonthMismatch');
    }
    
    // Check if monthly booking is not too far in the future
    const maxFutureMonths = 3; // Allow booking up to 3 months in advance
    const futureDate = new Date(now.getFullYear(), now.getMonth() + maxFutureMonths, 1);
    const bookingFutureDate = new Date(bookingYear, bookingMonth - 1, 1);
    
    if (bookingFutureDate > futureDate) {
      return helpers.error('custom.tooFarInFuture', { maxMonths: maxFutureMonths });
    }
  }
  
  return value;
}).messages({
  'custom.dateMonthMismatch': 'Booking date must match the specified month and year',
  'custom.tooFarInFuture': 'Monthly bookings cannot be made more than {{#maxMonths}} months in advance',
});

export const coworkingBookingCancelSchema = Joi.object({
  cancellationReason: Joi.string().min(1).max(500).optional().messages({
    'string.min': 'Cancellation reason cannot be empty',
    'string.max': 'Cancellation reason cannot exceed 500 characters',
  }),
});

export const coworkingBookingIdSchema = Joi.object({
  id: Joi.string().hex().length(24).required().messages({
    'string.hex': 'Booking ID must be a valid MongoDB ObjectId',
    'string.length': 'Booking ID must be 24 characters long',
    'any.required': 'Booking ID is required',
  }),
});
