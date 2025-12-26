import { BookingStatus, SpaceType } from '../types/spaceEnums';
import { IBookingDocument } from '../models/bookingModel';
import { ISpaceDocument } from '../models/spaceModel';
import { Booking } from '../models/bookingModel';
import { Space } from '../models/spaceModel';
import mongoose from 'mongoose';

/**
 * Validation error interface for clear error messages
 */
export interface ValidationError {
  code: string;
  message: string;
  field?: string;
  details?: any;
}

/**
 * Booking validation result interface
 */
export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings?: string[];
}

/**
 * Strategy interface for different space type validations
 */
export interface SpaceValidationStrategy {
  validateBooking(booking: Partial<IBookingDocument>): Promise<ValidationResult>;
  getMinimumAdvanceBookingHours(): number;
  getMinimumDurationHours(): number;
  getBufferHours(): number;
}

/**
 * Event space validation strategy
 */
export class EventSpaceValidationStrategy implements SpaceValidationStrategy {
  getMinimumAdvanceBookingHours(): number {
    return 14 * 24; // 2 weeks in hours
  }

  getMinimumDurationHours(): number {
    return 2; // 2 hours minimum
  }

  getBufferHours(): number {
    return 3; // 3 hours buffer between events
  }

  async validateBooking(booking: Partial<IBookingDocument>): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: string[] = [];

    // Validate advance booking requirement
    const advanceBookingError = this.validateAdvanceBooking(booking);
    if (advanceBookingError) {
      errors.push(advanceBookingError);
    }

    // Validate minimum duration
    const durationError = this.validateMinimumDuration(booking);
    if (durationError) {
      errors.push(durationError);
    }

    // Validate buffer time
    const bufferError = await this.validateBufferTime(booking);
    if (bufferError) {
      errors.push(bufferError);
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings: warnings.length > 0 ? warnings : undefined,
    };
  }

  private validateAdvanceBooking(booking: Partial<IBookingDocument>): ValidationError | null {
    if (!booking.startTime) {
      return {
        code: 'MISSING_START_TIME',
        message: 'Start time is required for booking validation',
        field: 'startTime',
      };
    }

    const now = new Date();
    const bookingTime = new Date(booking.startTime);
    const minimumAdvanceTime = new Date(now.getTime() + this.getMinimumAdvanceBookingHours() * 60 * 60 * 1000);

    if (bookingTime < minimumAdvanceTime) {
      return {
        code: 'INSUFFICIENT_ADVANCE_BOOKING',
        message: `Event bookings must be made at least 2 weeks (${this.getMinimumAdvanceBookingHours()} hours) in advance`,
        field: 'startTime',
        details: {
          currentTime: now,
          bookingTime,
          minimumAdvanceTime,
          requiredAdvanceHours: this.getMinimumAdvanceBookingHours(),
        },
      };
    }

    return null;
  }

  private validateMinimumDuration(booking: Partial<IBookingDocument>): ValidationError | null {
    if (!booking.startTime || !booking.endTime) {
      return {
        code: 'MISSING_TIME_RANGE',
        message: 'Both start time and end time are required for duration validation',
        field: 'startTime',
      };
    }

    const startTime = new Date(booking.startTime);
    const endTime = new Date(booking.endTime);
    const durationMs = endTime.getTime() - startTime.getTime();
    const durationHours = durationMs / (1000 * 60 * 60);

    if (durationHours < this.getMinimumDurationHours()) {
      return {
        code: 'INSUFFICIENT_DURATION',
        message: `Event bookings must have a minimum duration of ${this.getMinimumDurationHours()} hours`,
        field: 'endTime',
        details: {
          actualDurationHours: durationHours,
          minimumDurationHours: this.getMinimumDurationHours(),
          startTime,
          endTime,
        },
      };
    }

    return null;
  }

  private async validateBufferTime(booking: Partial<IBookingDocument>): Promise<ValidationError | null> {
    if (!booking.startTime || !booking.endTime || !booking.spaceId) {
      return {
        code: 'MISSING_REQUIRED_FIELDS',
        message: 'Start time, end time, and space ID are required for buffer validation',
        field: 'startTime',
      };
    }

    const startTime = new Date(booking.startTime);
    const endTime = new Date(booking.endTime);
    const bufferHours = this.getBufferHours();

    // Check for conflicts before the booking (buffer before)
    const bufferStartBefore = new Date(startTime.getTime() - bufferHours * 60 * 60 * 1000);
    const bufferEndBefore = new Date(startTime.getTime());

    // Check for conflicts after the booking (buffer after)
    const bufferStartAfter = new Date(endTime.getTime());
    const bufferEndAfter = new Date(endTime.getTime() + bufferHours * 60 * 60 * 1000);

    try {
      // Check for existing bookings in the buffer periods
      const conflictingBookings = await Booking.find({
        spaceId: booking.spaceId,
        status: { $in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
        _id: { $ne: booking._id }, // Exclude current booking for updates
        $or: [
          // Buffer before: existing booking overlaps with buffer period
          {
            startTime: { $lt: bufferEndBefore },
            endTime: { $gt: bufferStartBefore },
          },
          // Buffer after: existing booking overlaps with buffer period
          {
            startTime: { $lt: bufferEndAfter },
            endTime: { $gt: bufferStartAfter },
          },
        ],
      });

      if (conflictingBookings.length > 0) {
        return {
          code: 'BUFFER_CONFLICT',
          message: `Event bookings require a ${bufferHours}-hour buffer between events. Conflicting bookings found.`,
          field: 'startTime',
          details: {
            bufferHours,
            conflictingBookings: conflictingBookings.map(b => ({
              id: b._id,
              startTime: b.startTime,
              endTime: b.endTime,
              status: b.status,
            })),
            bufferPeriods: {
              before: { start: bufferStartBefore, end: bufferEndBefore },
              after: { start: bufferStartAfter, end: bufferEndAfter },
            },
          },
        };
      }

      return null;
    } catch (error) {
      return {
        code: 'BUFFER_VALIDATION_ERROR',
        message: 'Error occurred while validating buffer time',
        field: 'startTime',
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
      };
    }
  }
}

/**
 * Coworking space validation strategy
 */
export class CoworkingSpaceValidationStrategy implements SpaceValidationStrategy {
  getMinimumAdvanceBookingHours(): number {
    return 0; // No advance booking requirement for coworking
  }

  getMinimumDurationHours(): number {
    return 1; // 1 hour minimum for coworking
  }

  getBufferHours(): number {
    return 0; // No buffer required for coworking
  }

  async validateBooking(booking: Partial<IBookingDocument>): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: string[] = [];

    // Validate minimum duration
    const durationError = this.validateMinimumDuration(booking);
    if (durationError) {
      errors.push(durationError);
    }

    // Validate that booking is not too far in the future (optional business rule)
    const futureBookingError = this.validateFutureBooking(booking);
    if (futureBookingError) {
      warnings.push(futureBookingError.message);
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings: warnings.length > 0 ? warnings : undefined,
    };
  }

  private validateMinimumDuration(booking: Partial<IBookingDocument>): ValidationError | null {
    if (!booking.startTime || !booking.endTime) {
      return {
        code: 'MISSING_TIME_RANGE',
        message: 'Both start time and end time are required for duration validation',
        field: 'startTime',
      };
    }

    const startTime = new Date(booking.startTime);
    const endTime = new Date(booking.endTime);
    const durationMs = endTime.getTime() - startTime.getTime();
    const durationHours = durationMs / (1000 * 60 * 60);

    if (durationHours < this.getMinimumDurationHours()) {
      return {
        code: 'INSUFFICIENT_DURATION',
        message: `Coworking bookings must have a minimum duration of ${this.getMinimumDurationHours()} hour(s)`,
        field: 'endTime',
        details: {
          actualDurationHours: durationHours,
          minimumDurationHours: this.getMinimumDurationHours(),
          startTime,
          endTime,
        },
      };
    }

    return null;
  }

  private validateFutureBooking(booking: Partial<IBookingDocument>): ValidationError | null {
    if (!booking.startTime) {
      return null;
    }

    const now = new Date();
    const bookingTime = new Date(booking.startTime);
    const maxFutureHours = 30 * 24; // 30 days in advance
    const maxFutureTime = new Date(now.getTime() + maxFutureHours * 60 * 60 * 1000);

    if (bookingTime > maxFutureTime) {
      return {
        code: 'BOOKING_TOO_FAR_FUTURE',
        message: `Coworking bookings cannot be made more than ${maxFutureHours} hours (30 days) in advance`,
        field: 'startTime',
        details: {
          currentTime: now,
          bookingTime,
          maxFutureTime,
          maxFutureHours,
        },
      };
    }

    return null;
  }
}

/**
 * Boardroom space validation strategy
 */
export class BoardroomSpaceValidationStrategy implements SpaceValidationStrategy {
  getMinimumAdvanceBookingHours(): number {
    return 24; // 24 hours advance booking for boardrooms
  }

  getMinimumDurationHours(): number {
    return 1; // 1 hour minimum for boardrooms
  }

  getBufferHours(): number {
    return 1; // 1 hour buffer between boardroom bookings
  }

  async validateBooking(booking: Partial<IBookingDocument>): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: string[] = [];

    // Validate advance booking requirement
    const advanceBookingError = this.validateAdvanceBooking(booking);
    if (advanceBookingError) {
      errors.push(advanceBookingError);
    }

    // Validate minimum duration
    const durationError = this.validateMinimumDuration(booking);
    if (durationError) {
      errors.push(durationError);
    }

    // Validate buffer time
    const bufferError = await this.validateBufferTime(booking);
    if (bufferError) {
      errors.push(bufferError);
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings: warnings.length > 0 ? warnings : undefined,
    };
  }

  private validateAdvanceBooking(booking: Partial<IBookingDocument>): ValidationError | null {
    if (!booking.startTime) {
      return {
        code: 'MISSING_START_TIME',
        message: 'Start time is required for booking validation',
        field: 'startTime',
      };
    }

    const now = new Date();
    const bookingTime = new Date(booking.startTime);
    const minimumAdvanceTime = new Date(now.getTime() + this.getMinimumAdvanceBookingHours() * 60 * 60 * 1000);

    if (bookingTime < minimumAdvanceTime) {
      return {
        code: 'INSUFFICIENT_ADVANCE_BOOKING',
        message: `Boardroom bookings must be made at least ${this.getMinimumAdvanceBookingHours()} hours in advance`,
        field: 'startTime',
        details: {
          currentTime: now,
          bookingTime,
          minimumAdvanceTime,
          requiredAdvanceHours: this.getMinimumAdvanceBookingHours(),
        },
      };
    }

    return null;
  }

  private validateMinimumDuration(booking: Partial<IBookingDocument>): ValidationError | null {
    if (!booking.startTime || !booking.endTime) {
      return {
        code: 'MISSING_TIME_RANGE',
        message: 'Both start time and end time are required for duration validation',
        field: 'startTime',
      };
    }

    const startTime = new Date(booking.startTime);
    const endTime = new Date(booking.endTime);
    const durationMs = endTime.getTime() - startTime.getTime();
    const durationHours = durationMs / (1000 * 60 * 60);

    if (durationHours < this.getMinimumDurationHours()) {
      return {
        code: 'INSUFFICIENT_DURATION',
        message: `Boardroom bookings must have a minimum duration of ${this.getMinimumDurationHours()} hour(s)`,
        field: 'endTime',
        details: {
          actualDurationHours: durationHours,
          minimumDurationHours: this.getMinimumDurationHours(),
          startTime,
          endTime,
        },
      };
    }

    return null;
  }

  private async validateBufferTime(booking: Partial<IBookingDocument>): Promise<ValidationError | null> {
    if (!booking.startTime || !booking.endTime || !booking.spaceId) {
      return {
        code: 'MISSING_REQUIRED_FIELDS',
        message: 'Start time, end time, and space ID are required for buffer validation',
        field: 'startTime',
      };
    }

    const startTime = new Date(booking.startTime);
    const endTime = new Date(booking.endTime);
    const bufferHours = this.getBufferHours();

    // Check for conflicts in buffer periods
    const bufferStartBefore = new Date(startTime.getTime() - bufferHours * 60 * 60 * 1000);
    const bufferEndBefore = new Date(startTime.getTime());
    const bufferStartAfter = new Date(endTime.getTime());
    const bufferEndAfter = new Date(endTime.getTime() + bufferHours * 60 * 60 * 1000);

    try {
      const conflictingBookings = await Booking.find({
        spaceId: booking.spaceId,
        status: { $in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
        _id: { $ne: booking._id },
        $or: [
          {
            startTime: { $lt: bufferEndBefore },
            endTime: { $gt: bufferStartBefore },
          },
          {
            startTime: { $lt: bufferEndAfter },
            endTime: { $gt: bufferStartAfter },
          },
        ],
      });

      if (conflictingBookings.length > 0) {
        return {
          code: 'BUFFER_CONFLICT',
          message: `Boardroom bookings require a ${bufferHours}-hour buffer between bookings. Conflicting bookings found.`,
          field: 'startTime',
          details: {
            bufferHours,
            conflictingBookings: conflictingBookings.map(b => ({
              id: b._id,
              startTime: b.startTime,
              endTime: b.endTime,
              status: b.status,
            })),
            bufferPeriods: {
              before: { start: bufferStartBefore, end: bufferEndBefore },
              after: { start: bufferStartAfter, end: bufferEndAfter },
            },
          },
        };
      }

      return null;
    } catch (error) {
      return {
        code: 'BUFFER_VALIDATION_ERROR',
        message: 'Error occurred while validating buffer time',
        field: 'startTime',
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
      };
    }
  }
}

/**
 * Main BookingValidator class that orchestrates all validation logic
 */
export class BookingValidator {
  private strategies: Map<SpaceType, SpaceValidationStrategy>;
  private availabilityCache: Map<string, { data: any; timestamp: number }>;
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 minutes cache TTL

  constructor() {
    this.strategies = new Map();
    this.availabilityCache = new Map();
    
    // Initialize strategies for different space types
    this.strategies.set(SpaceType.EVENT, new EventSpaceValidationStrategy());
    this.strategies.set(SpaceType.COWORKING, new CoworkingSpaceValidationStrategy());
    this.strategies.set(SpaceType.BOARDROOM, new BoardroomSpaceValidationStrategy());
  }

  /**
   * Validate a booking against all business rules
   */
  async validateBooking(booking: Partial<IBookingDocument>): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: string[] = [];

    try {
      // Basic validation
      const basicValidation = this.validateBasicFields(booking);
      if (!basicValidation.isValid) {
        errors.push(...basicValidation.errors);
        return { isValid: false, errors };
      }

      // Get space information
      const space = await this.getSpace(booking.spaceId!.toString());
      if (!space) {
        errors.push({
          code: 'SPACE_NOT_FOUND',
          message: 'Space not found',
          field: 'spaceId',
        });
        return { isValid: false, errors };
      }

      // Check if space is available
      if (space.status !== 'available') {
        errors.push({
          code: 'SPACE_UNAVAILABLE',
          message: `Space is currently ${space.status}`,
          field: 'spaceId',
          details: { spaceStatus: space.status },
        });
        return { isValid: false, errors };
      }

      // Get appropriate validation strategy
      const strategy = this.strategies.get(space.type);
      if (!strategy) {
        errors.push({
          code: 'UNSUPPORTED_SPACE_TYPE',
          message: `No validation strategy found for space type: ${space.type}`,
          field: 'spaceId',
          details: { spaceType: space.type },
        });
        return { isValid: false, errors };
      }

      // Apply space-specific validation
      const spaceValidation = await strategy.validateBooking(booking);
      if (!spaceValidation.isValid) {
        errors.push(...spaceValidation.errors);
      }
      if (spaceValidation.warnings) {
        warnings.push(...spaceValidation.warnings);
      }

      // Check for timezone and daylight saving edge cases
      const timezoneValidation = this.validateTimezoneEdgeCases(booking);
      if (!timezoneValidation.isValid) {
        errors.push(...timezoneValidation.errors);
      }

      return {
        isValid: errors.length === 0,
        errors,
        warnings: warnings.length > 0 ? warnings : undefined,
      };
    } catch (error) {
      return {
        isValid: false,
        errors: [{
          code: 'VALIDATION_ERROR',
          message: 'An unexpected error occurred during validation',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        }],
      };
    }
  }

  /**
   * Check space availability with caching for performance
   */
  async checkAvailability(
    spaceId: string,
    startTime: Date,
    endTime: Date,
    excludeBookingId?: string,
  ): Promise<{ isAvailable: boolean; conflicts?: any[] }> {
    const cacheKey = `${spaceId}-${startTime.getTime()}-${endTime.getTime()}-${excludeBookingId || 'none'}`;
    
    // Check cache first
    const cached = this.availabilityCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL) {
      return cached.data;
    }

    try {
      // Use the existing model method for availability check
      const isAvailable = await Booking.checkAvailability(spaceId, startTime, endTime, excludeBookingId);
      
      // Get conflicts for detailed information
      const conflicts = await this.getConflictingBookings(spaceId, startTime, endTime, excludeBookingId);
      
      const result = {
        isAvailable,
        conflicts: conflicts.length > 0 ? conflicts : undefined,
      };

      // Cache the result
      this.availabilityCache.set(cacheKey, {
        data: result,
        timestamp: Date.now(),
      });

      return result;
    } catch (error) {
      throw new Error(`Availability check failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get conflicting bookings for detailed conflict information
   */
  private async getConflictingBookings(
    spaceId: string,
    startTime: Date,
    endTime: Date,
    excludeBookingId?: string,
  ): Promise<any[]> {
    const query: any = {
      spaceId: new mongoose.Types.ObjectId(spaceId),
      status: { $in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
      $or: [
        {
          startTime: { $lte: startTime },
          endTime: { $gt: startTime },
        },
        {
          startTime: { $lt: endTime },
          endTime: { $gte: endTime },
        },
        {
          startTime: { $gte: startTime },
          endTime: { $lte: endTime },
        },
        {
          startTime: { $lte: startTime },
          endTime: { $gte: endTime },
        },
      ],
    };

    if (excludeBookingId) {
      query._id = { $ne: new mongoose.Types.ObjectId(excludeBookingId) };
    }

    return await Booking.find(query).select('_id startTime endTime status contactInfo');
  }

  /**
   * Validate basic required fields
   */
  private validateBasicFields(booking: Partial<IBookingDocument>): ValidationResult {
    const errors: ValidationError[] = [];

    if (!booking.spaceId) {
      errors.push({
        code: 'MISSING_SPACE_ID',
        message: 'Space ID is required',
        field: 'spaceId',
      });
    }

    if (!booking.startTime) {
      errors.push({
        code: 'MISSING_START_TIME',
        message: 'Start time is required',
        field: 'startTime',
      });
    }

    if (!booking.endTime) {
      errors.push({
        code: 'MISSING_END_TIME',
        message: 'End time is required',
        field: 'endTime',
      });
    }

    if (booking.startTime && booking.endTime) {
      const startTime = new Date(booking.startTime);
      const endTime = new Date(booking.endTime);

      if (startTime >= endTime) {
        errors.push({
          code: 'INVALID_TIME_RANGE',
          message: 'End time must be after start time',
          field: 'endTime',
        });
      }

      if (startTime < new Date()) {
        errors.push({
          code: 'PAST_START_TIME',
          message: 'Start time cannot be in the past',
          field: 'startTime',
        });
      }
    }

    if (!booking.contactInfo) {
      errors.push({
        code: 'MISSING_CONTACT_INFO',
        message: 'Contact information is required',
        field: 'contactInfo',
      });
    } else {
      if (!booking.contactInfo.name) {
        errors.push({
          code: 'MISSING_CONTACT_NAME',
          message: 'Contact name is required',
          field: 'contactInfo.name',
        });
      }
      if (!booking.contactInfo.email) {
        errors.push({
          code: 'MISSING_CONTACT_EMAIL',
          message: 'Contact email is required',
          field: 'contactInfo.email',
        });
      }
      if (!booking.contactInfo.phone) {
        errors.push({
          code: 'MISSING_CONTACT_PHONE',
          message: 'Contact phone is required',
          field: 'contactInfo.phone',
        });
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  /**
   * Validate timezone and daylight saving edge cases
   */
  private validateTimezoneEdgeCases(booking: Partial<IBookingDocument>): ValidationResult {
    const errors: ValidationError[] = [];

    if (!booking.startTime || !booking.endTime) {
      return { isValid: true, errors: [] };
    }

    const startTime = new Date(booking.startTime);
    const endTime = new Date(booking.endTime);

    // Check for daylight saving time transitions
    const startOffset = startTime.getTimezoneOffset();
    const endOffset = endTime.getTimezoneOffset();

    if (startOffset !== endOffset) {
      // This might indicate a daylight saving time transition
      // Add a warning but don't fail validation
      console.warn('Booking spans daylight saving time transition', {
        startTime,
        endTime,
        startOffset,
        endOffset,
      });
    }

    // Check for very long bookings (potential timezone issues)
    const durationMs = endTime.getTime() - startTime.getTime();
    const durationDays = durationMs / (1000 * 60 * 60 * 24);

    if (durationDays > 30) {
      errors.push({
        code: 'BOOKING_TOO_LONG',
        message: 'Bookings cannot exceed 30 days',
        field: 'endTime',
        details: { durationDays },
      });
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  /**
   * Get space by ID
   */
  private async getSpace(spaceId: string): Promise<ISpaceDocument | null> {
    try {
      return await Space.findById(spaceId);
    } catch (error) {
      console.error('Error fetching space:', error);
      throw error;
    }
  }

  /**
   * Clear availability cache (useful for testing or manual cache invalidation)
   */
  clearCache(): void {
    this.availabilityCache.clear();
  }

  /**
   * Get cache statistics for monitoring
   */
  getCacheStats(): { size: number; keys: string[] } {
    return {
      size: this.availabilityCache.size,
      keys: Array.from(this.availabilityCache.keys()),
    };
  }
}

// Export singleton instance
export const bookingValidator = new BookingValidator();
