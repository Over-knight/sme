import { Booking } from '../models/bookingModel';
import { Space } from '../models/spaceModel';
import { BookingStatus, SpaceType } from '../types/spaceEnums';
import { bookingValidator, ValidationResult } from '../validators/bookingValidator';
import { availabilityService, AvailabilityResult } from './availabilityService';
import { bookingLockService, BookingLockParams, LockInfo } from './bookingLockService';
import mongoose from 'mongoose';

/**
 * Interface for booking creation parameters
 */
export interface CreateBookingParams {
  spaceId: string;
  userId?: string;
  startTime: Date;
  endTime: Date;
  contactInfo: {
    name: string;
    email: string;
    phone: string;
  };
}

/**
 * Interface for booking update parameters
 */
export interface UpdateBookingParams {
  startTime?: Date;
  endTime?: Date;
  contactInfo?: {
    name: string;
    email: string;
    phone: string;
  };
  status?: BookingStatus;
}

/**
 * Interface for booking search parameters
 */
export interface BookingSearchParams {
  spaceId?: string;
  userId?: string;
  status?: BookingStatus;
  startDate?: Date;
  endDate?: Date;
  page?: number;
  limit?: number;
}

/**
 * Interface for booking response
 */
export interface BookingResponse {
  id: string;
  spaceId: string;
  userId?: string;
  startTime: Date;
  endTime: Date;
  status: BookingStatus;
  totalCost: number;
  contactInfo: {
    name: string;
    email: string;
    phone: string;
  };
  spaceInfo?: {
    id: string;
    name: string;
    type: SpaceType;
    capacity: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Main Booking Service
 * Orchestrates all booking operations with business rule validation and conflict prevention
 */
export class BookingService {
  private readonly DEFAULT_PAGE_SIZE = 20;
  private readonly MAX_PAGE_SIZE = 100;

  /**
   * Create a new booking with full validation and conflict prevention
   */
  async createBooking(params: CreateBookingParams): Promise<BookingResponse> {
    const lockParams: BookingLockParams = {
      spaceId: params.spaceId,
      startTime: params.startTime,
      endTime: params.endTime,
      userId: params.userId,
    };

    let lockInfo: LockInfo | null = null;

    try {
      // Acquire pessimistic lock to prevent race conditions
      lockInfo = await bookingLockService.acquireLock(lockParams);
      if (!lockInfo) {
        throw new Error('Unable to acquire booking lock. Another booking operation may be in progress.');
      }

      // Validate the booking against all business rules
      const validationResult = await bookingValidator.validateBooking({
        spaceId: new mongoose.Types.ObjectId(params.spaceId),
        userId: params.userId ? new mongoose.Types.ObjectId(params.userId) : undefined,
        startTime: params.startTime,
        endTime: params.endTime,
        contactInfo: params.contactInfo,
      });

      if (!validationResult.isValid) {
        const errorMessages = validationResult.errors.map(error => error.message).join('; ');
        throw new Error(`Booking validation failed: ${errorMessages}`);
      }

      // Check availability one more time (double-check)
      const availabilityResult = await availabilityService.checkTimeSlotAvailability(
        params.spaceId,
        params.startTime,
        params.endTime,
      );

      if (!availabilityResult.isAvailable) {
        throw new Error('Space is no longer available for the requested time slot');
      }

      // Calculate total cost
      const totalCost = await this.calculateBookingCost(
        params.spaceId,
        params.startTime,
        params.endTime,
      );

      // Create the booking
      const booking = new Booking({
        spaceId: new mongoose.Types.ObjectId(params.spaceId),
        userId: params.userId ? new mongoose.Types.ObjectId(params.userId) : undefined,
        startTime: params.startTime,
        endTime: params.endTime,
        status: BookingStatus.PENDING,
        totalCost,
        contactInfo: params.contactInfo,
      });

      const savedBooking = await booking.save();

      // Get space information for response
      const space = await Space.findById(params.spaceId);
      if (!space) {
        throw new Error('Space not found after booking creation');
      }

      return this.formatBookingResponse(savedBooking, space);
    } catch (error) {
      throw new Error(`Failed to create booking: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      // Always release the lock
      if (lockInfo) {
        await bookingLockService.releaseLock(lockInfo);
      }
    }
  }

  /**
   * Update an existing booking
   */
  async updateBooking(bookingId: string, params: UpdateBookingParams): Promise<BookingResponse> {
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      throw new Error('Booking not found');
    }

    // If updating time, we need to validate the new time slot
    if (params.startTime || params.endTime) {
      const newStartTime = params.startTime || booking.startTime;
      const newEndTime = params.endTime || booking.endTime;

      const lockParams: BookingLockParams = {
        spaceId: booking.spaceId.toString(),
        startTime: newStartTime,
        endTime: newEndTime,
        userId: booking.userId?.toString(),
      };

      let lockInfo: LockInfo | null = null;

      try {
        // Acquire lock for the new time slot
        lockInfo = await bookingLockService.acquireLock(lockParams);
        if (!lockInfo) {
          throw new Error('Unable to acquire booking lock for the new time slot');
        }

        // Validate the updated booking
        const validationResult = await bookingValidator.validateBooking({
          _id: booking._id,
          spaceId: booking.spaceId,
          userId: booking.userId,
          startTime: newStartTime,
          endTime: newEndTime,
          contactInfo: params.contactInfo || booking.contactInfo,
        });

        if (!validationResult.isValid) {
          const errorMessages = validationResult.errors.map(error => error.message).join('; ');
          throw new Error(`Booking update validation failed: ${errorMessages}`);
        }

        // Check availability for the new time slot (excluding current booking)
        const availabilityResult = await availabilityService.checkTimeSlotAvailability(
          booking.spaceId.toString(),
          newStartTime,
          newEndTime,
          bookingId,
        );

        if (!availabilityResult.isAvailable) {
          throw new Error('Space is no longer available for the requested time slot');
        }

        // Update booking fields
        if (params.startTime) booking.startTime = params.startTime;
        if (params.endTime) booking.endTime = params.endTime;
        if (params.contactInfo) booking.contactInfo = params.contactInfo;
        if (params.status) booking.status = params.status;

        // Recalculate cost if time changed
        if (params.startTime || params.endTime) {
          booking.totalCost = await this.calculateBookingCost(
            booking.spaceId.toString(),
            booking.startTime,
            booking.endTime,
          );
        }

        const updatedBooking = await booking.save();

        // Get space information for response
        const space = await Space.findById(booking.spaceId);
        if (!space) {
          throw new Error('Space not found after booking update');
        }

        return this.formatBookingResponse(updatedBooking, space);
      } finally {
        if (lockInfo) {
          await bookingLockService.releaseLock(lockInfo);
        }
      }
    } else {
      // No time changes, just update other fields
      if (params.contactInfo) booking.contactInfo = params.contactInfo;
      if (params.status) booking.status = params.status;

      const updatedBooking = await booking.save();

      // Get space information for response
      const space = await Space.findById(booking.spaceId);
      if (!space) {
        throw new Error('Space not found after booking update');
      }

      return this.formatBookingResponse(updatedBooking, space);
    }
  }

  /**
   * Cancel a booking
   */
    async cancelBooking(bookingId: string): Promise<BookingResponse> {
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      throw new Error('Booking not found');
    }

    if (booking.status === BookingStatus.CANCELLED) {
      throw new Error('Booking is already cancelled');
    }

    if (booking.status === BookingStatus.COMPLETED) {
      throw new Error('Cannot cancel a completed booking');
    }

    booking.status = BookingStatus.CANCELLED;
    const cancelledBooking = await booking.save();

    // Get space information for response
    const space = await Space.findById(booking.spaceId);
    if (!space) {
      throw new Error('Space not found after booking cancellation');
    }

    return this.formatBookingResponse(cancelledBooking, space);
  }

  /**
   * Get a booking by ID
   */
  async getBookingById(bookingId: string): Promise<BookingResponse> {
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      throw new Error('Booking not found');
    }

    const space = await Space.findById(booking.spaceId);
    if (!space) {
      throw new Error('Space not found');
    }

    return this.formatBookingResponse(booking, space);
  }

  /**
   * Search bookings with filters and pagination
   */
  async searchBookings(params: BookingSearchParams): Promise<{
    bookings: BookingResponse[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(this.MAX_PAGE_SIZE, Math.max(1, params.limit || this.DEFAULT_PAGE_SIZE));
    const skip = (page - 1) * limit;

    // Build query
    const query: any = {};

    if (params.spaceId) {
      query.spaceId = new mongoose.Types.ObjectId(params.spaceId);
    }

    if (params.userId) {
      query.userId = new mongoose.Types.ObjectId(params.userId);
    }

    if (params.status) {
      query.status = params.status;
    }

    if (params.startDate || params.endDate) {
      query.startTime = {};
      if (params.startDate) {
        query.startTime.$gte = params.startDate;
      }
      if (params.endDate) {
        query.startTime.$lte = params.endDate;
      }
    }

    // Execute query with pagination
    const [bookings, total] = await Promise.all([
      Booking.find(query)
        .sort({ startTime: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Booking.countDocuments(query),
    ]);

    // Get space information for each booking
    const spaceIds = [...new Set(bookings.map(b => b.spaceId.toString()))];
    const spaces = await Space.find({ _id: { $in: spaceIds } }).lean();
    const spaceMap = new Map(spaces.map(s => [s._id.toString(), s]));

    const formattedBookings = bookings.map(booking => {
      const space = spaceMap.get(booking.spaceId.toString());
      return this.formatBookingResponse(booking, space!);
    });

    return {
      bookings: formattedBookings,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Check availability for a specific time slot
   */
  async checkAvailability(
    spaceId: string,
    startTime: Date,
    endTime: Date,
    excludeBookingId?: string,
  ): Promise<AvailabilityResult> {
    return await availabilityService.checkTimeSlotAvailability(
      spaceId,
      startTime,
      endTime,
      excludeBookingId,
    );
  }

  /**
   * Find available time slots
   */
  async findAvailableSlots(params: {
    spaceId?: string;
    spaceType?: SpaceType;
    startDate: Date;
    endDate: Date;
    duration?: number;
    capacity?: number;
  }): Promise<AvailabilityResult[]> {
    return await availabilityService.findAvailableSlots(params);
  }

  /**
   * Get booking statistics for a space
   */
  async getBookingStats(spaceId: string, days: number = 30): Promise<{
    totalBookings: number;
    totalHours: number;
    utilizationRate: number;
    averageBookingDuration: number;
  }> {
    return await availabilityService.getAvailabilityStats(spaceId, days);
  }

  /**
   * Calculate booking cost based on space rates and duration
   */
  private async calculateBookingCost(
    spaceId: string,
    startTime: Date,
    endTime: Date,
  ): Promise<number> {
    const space = await Space.findById(spaceId);
    if (!space) {
      throw new Error('Space not found for cost calculation');
    }

    const durationMs = endTime.getTime() - startTime.getTime();
    const durationHours = durationMs / (1000 * 60 * 60);

    // Use hourly rate for now (can be extended to support daily/monthly rates)
    return space.hourly_rate * durationHours;
  }

  /**
   * Format booking response with space information
   */
  private formatBookingResponse(booking: any, space: any): BookingResponse {
    return {
      id: booking._id.toString(),
      spaceId: booking.spaceId.toString(),
      userId: booking.userId?.toString(),
      startTime: booking.startTime,
      endTime: booking.endTime,
      status: booking.status,
      totalCost: booking.totalCost,
      contactInfo: booking.contactInfo,
      spaceInfo: space ? {
        id: space._id.toString(),
        name: space.name,
        type: space.type,
        capacity: space.capacity,
      } : undefined,
      createdAt: booking.createdAt,
      updatedAt: booking.updatedAt,
    };
  }

  /**
   * Validate booking parameters before processing
   */
  async validateBookingParams(params: CreateBookingParams): Promise<ValidationResult> {
    return await bookingValidator.validateBooking({
      spaceId: new mongoose.Types.ObjectId(params.spaceId),
      userId: params.userId ? new mongoose.Types.ObjectId(params.userId) : undefined,
      startTime: params.startTime,
      endTime: params.endTime,
      contactInfo: params.contactInfo,
    });
  }

  /**
   * Get lock status for a booking operation
   */
  async getLockStatus(params: BookingLockParams): Promise<LockInfo | null> {
    return await bookingLockService.isLocked(params);
  }

  /**
   * Clean up expired locks (maintenance operation)
   */
  async cleanupExpiredLocks(): Promise<number> {
    return await bookingLockService.cleanupExpiredLocks();
  }

  /**
   * Get service statistics for monitoring
   */
  async getServiceStats(): Promise<{
    lockStats: any;
    cacheStats: {
      validator: any;
      availability: any;
    };
  }> {
    const [lockStats, validatorCacheStats, availabilityCacheStats] = await Promise.all([
      bookingLockService.getLockStats(),
      bookingValidator.getCacheStats(),
      availabilityService.getCacheStats(),
    ]);

    return {
      lockStats,
      cacheStats: {
        validator: validatorCacheStats,
        availability: availabilityCacheStats,
      },
    };
  }
}

// Export singleton instance
export const bookingService = new BookingService();