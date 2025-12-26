import { Booking } from '../models/bookingModel';
import { Space } from '../models/spaceModel';
import { BookingStatus, SpaceType } from '../types/spaceEnums';
import mongoose from 'mongoose';
import { bookingValidator } from '../validators/bookingValidator';

/**
 * Interface for availability calculation results
 */
export interface AvailabilityResult {
  isAvailable: boolean;
  conflicts: ConflictInfo[];
  availableSlots?: TimeSlot[];
  spaceInfo: {
    id: string;
    name: string;
    type: SpaceType;
    capacity: number;
  };
}

/**
 * Interface for conflict information
 */
export interface ConflictInfo {
  bookingId: string;
  startTime: Date;
  endTime: Date;
  status: BookingStatus;
  contactInfo: {
    name: string;
    email: string;
  };
  conflictType: 'overlap' | 'buffer' | 'adjacent';
}

/**
 * Interface for available time slots
 */
export interface TimeSlot {
  startTime: Date;
  endTime: Date;
  duration: number; // in hours
  isRecommended: boolean; // based on space type preferences
}

/**
 * Interface for availability search parameters
 */
export interface AvailabilitySearchParams {
  spaceId?: string;
  spaceType?: SpaceType;
  startDate: Date;
  endDate: Date;
  duration?: number; // in hours
  capacity?: number;
  includeBuffer?: boolean;
}

/**
 * Space Availability Calculator Service
 * Handles complex availability calculations with caching and optimization
 */
export class AvailabilityService {
  private availabilityCache: Map<string, { data: AvailabilityResult; timestamp: number }>;
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 minutes
  private readonly MAX_SEARCH_DAYS = 90; // Maximum days to search ahead

  constructor() {
    this.availabilityCache = new Map();
  }

  /**
   * Check availability for a specific time slot
   */
  async checkTimeSlotAvailability(
    spaceId: string,
    startTime: Date,
    endTime: Date,
    excludeBookingId?: string,
  ): Promise<AvailabilityResult> {
    const cacheKey = `slot-${spaceId}-${startTime.getTime()}-${endTime.getTime()}-${excludeBookingId || 'none'}`;
    
    // Check cache first
    const cached = this.availabilityCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL) {
      return cached.data;
    }

    try {
      // Debug: log connection and space collection state
      const connState = mongoose.connection.readyState;
      const connStateStr = ['disconnected', 'connected', 'connecting', 'disconnecting'][connState] || 'unknown';
      console.log(`AvailabilityService - MongoDB connection state: ${connStateStr} (${connState})`);
      const totalSpaces = await Space.countDocuments({});
      console.log(`AvailabilityService - total spaces in DB: ${totalSpaces}`);
      const sampleSpaces = await Space.find({}).select('_id name status').limit(10);
      console.log('AvailabilityService - sample spaces:', sampleSpaces.map(s => ({ id: (s as any)._id.toString(), name: s.name, status: s.status })));

      // Get space information
      const space = await Space.findById(spaceId);
      if (!space) {
        throw new Error('Space not found');
      }

      // Check basic availability using the validator
      const availabilityCheck = await bookingValidator.checkAvailability(
        spaceId,
        startTime,
        endTime,
        excludeBookingId,
      );

      // Get detailed conflict information
      const conflicts = await this.getDetailedConflicts(
        spaceId,
        startTime,
        endTime,
        excludeBookingId,
      );

      const result: AvailabilityResult = {
        isAvailable: availabilityCheck.isAvailable,
        conflicts,
        spaceInfo: {
          id: (space as any)._id.toString(),
          name: space.name,
          type: space.type,
          capacity: space.capacity,
        },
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
   * Find available time slots within a date range
   */
  async findAvailableSlots(params: AvailabilitySearchParams): Promise<AvailabilityResult[]> {
    const { startDate, endDate, duration = 2, spaceType, capacity } = params;
    
    // Validate date range
    const daysDiff = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
    if (daysDiff > this.MAX_SEARCH_DAYS) {
      throw new Error(`Search range cannot exceed ${this.MAX_SEARCH_DAYS} days`);
    }

    try {
      // Get spaces based on criteria
      const spaces = await this.getSpacesByCriteria({ spaceType, capacity });
      
      const results: AvailabilityResult[] = [];

      for (const space of spaces) {
        const spaceAvailability = await this.calculateSpaceAvailability(
          space._id.toString(),
          startDate,
          endDate,
          duration,
        );
        results.push(spaceAvailability);
      }

      return results;
    } catch (error) {
      throw new Error(`Slot search failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Calculate availability for a specific space over a date range
   */
  private async calculateSpaceAvailability(
    spaceId: string,
    startDate: Date,
    endDate: Date,
    duration: number,
  ): Promise<AvailabilityResult> {
    const space = await Space.findById(spaceId);
    if (!space) {
      throw new Error('Space not found');
    }

    // Get all existing bookings for the space in the date range
    const existingBookings = await Booking.find({
      spaceId: new mongoose.Types.ObjectId(spaceId),
      status: { $in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
      startTime: { $gte: startDate },
      endTime: { $lte: endDate },
    }).sort({ startTime: 1 });

    // Calculate available slots
    const availableSlots = this.calculateAvailableSlots(
      startDate,
      endDate,
      duration,
      existingBookings,
      space.type,
    );

    return {
      isAvailable: availableSlots.length > 0,
      conflicts: [],
      availableSlots,
      spaceInfo: {
        id: (space as any)._id.toString(),
        name: space.name,
        type: space.type,
        capacity: space.capacity,
      },
    };
  }

  /**
   * Calculate available time slots between existing bookings
   */
  private calculateAvailableSlots(
    startDate: Date,
    endDate: Date,
    duration: number,
    existingBookings: any[],
    spaceType: SpaceType,
  ): TimeSlot[] {
    const slots: TimeSlot[] = [];
    const durationMs = duration * 60 * 60 * 1000;

    // Get buffer requirements based on space type
    const bufferHours = this.getBufferHoursForSpaceType(spaceType);
    const bufferMs = bufferHours * 60 * 60 * 1000;

    const currentTime = new Date(startDate);

    // Normalize to hour boundaries for better slot calculation
    currentTime.setMinutes(0, 0, 0);

    while (currentTime.getTime() + durationMs <= endDate.getTime()) {
      const slotEndTime = new Date(currentTime.getTime() + durationMs);
      
      // Check if this slot conflicts with any existing booking
      const hasConflict = existingBookings.some(booking => {
        const bookingStart = new Date(booking.startTime);
        const bookingEnd = new Date(booking.endTime);
        
        // Check for direct overlap
        if (this.timesOverlap(currentTime, slotEndTime, bookingStart, bookingEnd)) {
          return true;
        }
        
        // Check for buffer conflicts
        if (bufferMs > 0) {
          const slotStartWithBuffer = new Date(currentTime.getTime() - bufferMs);
          const slotEndWithBuffer = new Date(slotEndTime.getTime() + bufferMs);
          
          if (this.timesOverlap(slotStartWithBuffer, slotEndWithBuffer, bookingStart, bookingEnd)) {
            return true;
          }
        }
        
        return false;
      });

      if (!hasConflict) {
        slots.push({
          startTime: new Date(currentTime),
          endTime: new Date(slotEndTime),
          duration,
          isRecommended: this.isRecommendedTimeSlot(currentTime, spaceType),
        });
      }

      // Move to next hour
      currentTime.setTime(currentTime.getTime() + 60 * 60 * 1000);
    }

    return slots;
  }

  /**
   * Get detailed conflict information
   */
  private async getDetailedConflicts(
    spaceId: string,
    startTime: Date,
    endTime: Date,
    excludeBookingId?: string,
  ): Promise<ConflictInfo[]> {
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

    const conflictingBookings = await Booking.find(query)
      .select('_id startTime endTime status contactInfo')
      .sort({ startTime: 1 });

    return conflictingBookings.map(booking => ({
      bookingId: (booking as any)._id.toString(),
      startTime: booking.startTime,
      endTime: booking.endTime,
      status: booking.status,
      contactInfo: {
        name: booking.contactInfo.name,
        email: booking.contactInfo.email,
      },
      conflictType: this.determineConflictType(startTime, endTime, booking.startTime, booking.endTime),
    }));
  }

  /**
   * Determine the type of conflict between time ranges
   */
  private determineConflictType(
    requestedStart: Date,
    requestedEnd: Date,
    existingStart: Date,
    existingEnd: Date,
  ): 'overlap' | 'buffer' | 'adjacent' {
    // Direct overlap
    if (this.timesOverlap(requestedStart, requestedEnd, existingStart, existingEnd)) {
      return 'overlap';
    }

    // Adjacent (touching)
    const timeDiff = Math.abs(requestedStart.getTime() - existingEnd.getTime());
    if (timeDiff < 60 * 60 * 1000) { // Within 1 hour
      return 'adjacent';
    }

    // Buffer conflict (close but not touching)
    return 'buffer';
  }

  /**
   * Check if two time ranges overlap
   */
  private timesOverlap(
    start1: Date,
    end1: Date,
    start2: Date,
    end2: Date,
  ): boolean {
    return start1 < end2 && start2 < end1;
  }

  /**
   * Get buffer hours for different space types
   */
  private getBufferHoursForSpaceType(spaceType: SpaceType): number {
    switch (spaceType) {
      case SpaceType.EVENT:
        return 3; // 3 hours buffer for events
      case SpaceType.BOARDROOM:
        return 1; // 1 hour buffer for boardrooms
      case SpaceType.COWORKING:
        return 0; // No buffer for coworking
      default:
        return 0;
    }
  }

  /**
   * Check if a time slot is recommended based on space type
   */
  private isRecommendedTimeSlot(startTime: Date, spaceType: SpaceType): boolean {
    const hour = startTime.getHours();
    
    switch (spaceType) {
      case SpaceType.EVENT:
        // Events are recommended during business hours (9 AM - 6 PM)
        return hour >= 9 && hour <= 18;
      case SpaceType.BOARDROOM:
        // Boardrooms are recommended during business hours
        return hour >= 9 && hour <= 17;
      case SpaceType.COWORKING:
        // Coworking is recommended during extended hours
        return hour >= 7 && hour <= 20;
      default:
        return true;
    }
  }

  /**
   * Get spaces based on search criteria
   */
  private async getSpacesByCriteria(criteria: {
    spaceType?: SpaceType;
    capacity?: number;
  }): Promise<any[]> {
    const query: any = {
      status: 'available',
      deletedAt: { $exists: false },
    };

    if (criteria.spaceType) {
      query.type = criteria.spaceType;
    }

    if (criteria.capacity) {
      query.capacity = { $gte: criteria.capacity };
    }

    return await Space.find(query).sort({ name: 1 });
  }

  /**
   * Get availability statistics for monitoring
   */
  async getAvailabilityStats(spaceId: string, days: number = 30): Promise<{
    totalBookings: number;
    totalHours: number;
    utilizationRate: number;
    averageBookingDuration: number;
  }> {
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - days * 24 * 60 * 60 * 1000);

    const bookings = await Booking.find({
      spaceId: new mongoose.Types.ObjectId(spaceId),
      status: { $in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
      startTime: { $gte: startDate },
      endTime: { $lte: endDate },
    });

    const totalBookings = bookings.length;
    const totalHours = bookings.reduce((sum, booking) => {
      const duration = (booking.endTime.getTime() - booking.startTime.getTime()) / (1000 * 60 * 60);
      return sum + duration;
    }, 0);

    const totalAvailableHours = days * 24; // Assuming 24/7 availability
    const utilizationRate = (totalHours / totalAvailableHours) * 100;
    const averageBookingDuration = totalBookings > 0 ? totalHours / totalBookings : 0;

    return {
      totalBookings,
      totalHours,
      utilizationRate: Math.round(utilizationRate * 100) / 100,
      averageBookingDuration: Math.round(averageBookingDuration * 100) / 100,
    };
  }

  /**
   * Clear availability cache
   */
  clearCache(): void {
    this.availabilityCache.clear();
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { size: number; keys: string[] } {
    return {
      size: this.availabilityCache.size,
      keys: Array.from(this.availabilityCache.keys()),
    };
  }
}

// Export singleton instance
export const availabilityService = new AvailabilityService();