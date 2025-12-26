import { GuestBookingSession, IGuestBookingSessionDocument } from '../models/guestBookingSessionModel';
import { Booking } from '../models/bookingModel';
import { Space } from '../models/spaceModel';
import { BookingStatus } from '../types/spaceEnums';
import { availabilityService } from './availabilityService';
import { bookingLockService, BookingLockParams } from './bookingLockService';
import { v4 as uuidv4 } from 'uuid';
import mongoose from 'mongoose';

/**
 * Interface for guest booking initialization parameters
 */
export interface InitializeGuestBookingParams {
  spaceId: string;
  startTime: Date;
  endTime: Date;
  guestInfo: {
    name: string;
    email: string;
    phone: string;
  };
}

/**
 * Interface for guest booking confirmation parameters
 */
export interface ConfirmGuestBookingParams {
  sessionId: string;
  paymentIntentId: string;
  idempotencyKey: string;
}

/**
 * Interface for guest booking initialization result
 */
export interface InitializeBookingResult {
  sessionId: string;
  booking: {
    spaceId: string;
    spaceName: string;
    startTime: Date;
    endTime: Date;
    totalCost: number;
    duration: number; // in hours
  };
  guestInfo: {
    name: string;
    email: string;
    phone: string;
  };
  expiresAt: Date;
  paymentWindow: number; // in minutes
}

/**
 * Interface for booking confirmation result
 */
export interface ConfirmBookingResult {
  bookingId: string;
  sessionId: string;
  status: BookingStatus;
  booking: {
    spaceId: string;
    spaceName: string;
    startTime: Date;
    endTime: Date;
    totalCost: number;
  };
  guestInfo: {
    name: string;
    email: string;
    phone: string;
  };
  confirmedAt: Date;
}

/**
 * Service for managing guest booking sessions and temporary holds
 */

export class GuestBookingService {
  private readonly PAYMENT_WINDOW_MINUTES = 15;

  /**
   * Initialize a guest booking session with temporary hold
   */
  async initializeBooking(params: InitializeGuestBookingParams): Promise<InitializeBookingResult> {
    const { spaceId, startTime, endTime, guestInfo } = params;

    // Debug: log the connection status and attempt to find the space by ID
    const connState = mongoose.connection.readyState;
    const connStateStr = ['disconnected', 'connected', 'connecting', 'disconnecting'][connState] || 'unknown';
    
    console.log(`MongoDB connection state: ${connStateStr} (${connState})`);
    console.log(`Looking for space with ID: ${spaceId}`);
    
    // Try to count all spaces first to verify connection is working
    const spaceCount = await Space.countDocuments({});
    console.log(`Total spaces in DB: ${spaceCount}`);
    
    // List all space IDs to debug
    const allSpaces = await Space.find({}).select('_id name type status');
    console.log('Available space IDs:', allSpaces.map(s => ({ 
      id: (s as any)._id.toString(),
      name: s.name,
      type: s.type, 
      status: s.status
    })));
    
    // Validate space exists and is available for events
    const space = await Space.findById(spaceId);
    if (!space) {
      // Use a consistent, test-friendly error message
      throw new Error('Space not found');
    }

    if (space.type !== 'event') {
      throw new Error('Space is not available for event bookings');
    }

    if (space.status !== 'available') {
      throw new Error('Space is not currently available');
    }

    // Check availability
    const availabilityResult = await availabilityService.checkTimeSlotAvailability(
      spaceId,
      startTime,
      endTime
    );

    if (!availabilityResult.isAvailable) {
      throw new Error('The requested time slot is not available');
    }

    // Calculate total cost (hourly rate * duration in hours)
    const durationInHours = (endTime.getTime() - startTime.getTime()) / (1000 * 60 * 60);
    const totalCost = space.hourly_rate * durationInHours;

    // Create session
    const sessionId = uuidv4();
    const expiresAt = new Date(Date.now() + this.PAYMENT_WINDOW_MINUTES * 60 * 1000);

    const session = await GuestBookingSession.create({
      sessionId,
      spaceId,
      guestInfo,
      bookingDetails: {
        startTime,
        endTime,
        totalCost,
      },
      status: 'initialized',
      expiresAt,
    });

    return {
      sessionId: session.sessionId,
      booking: {
        spaceId: spaceId,
        spaceName: space.name,
        startTime,
        endTime,
        totalCost,
        duration: durationInHours,
      },
      guestInfo,
      expiresAt,
      paymentWindow: this.PAYMENT_WINDOW_MINUTES,
    };
  }

  /**
   * Confirm a guest booking after payment
   */
  async confirmBooking(params: ConfirmGuestBookingParams): Promise<ConfirmBookingResult> {
    const { sessionId, paymentIntentId, idempotencyKey } = params;

    const session = await GuestBookingSession.findOne({ sessionId });
    if (!session) {
      throw new Error('Booking session not found');
    }

    if (session.status !== 'initialized') {
      throw new Error(`Booking session is in ${session.status} state and cannot be confirmed`);
    }

    if (session.expiresAt < new Date()) {
      await GuestBookingSession.findByIdAndUpdate(session._id, { status: 'expired' });
      throw new Error('Booking session has expired');
    }

    // Check if booking is still available (double-check for race conditions)
    const availabilityResult = await availabilityService.checkTimeSlotAvailability(
      session.spaceId.toString(),
      session.bookingDetails.startTime,
      session.bookingDetails.endTime
    );

    if (!availabilityResult.isAvailable) {
      throw new Error('The requested time slot is no longer available');
    }

    // Acquire lock to prevent race conditions during confirmation
    const lockParams: BookingLockParams = {
      spaceId: session.spaceId.toString(),
      startTime: session.bookingDetails.startTime,
      endTime: session.bookingDetails.endTime,
      lockDuration: 10000, // 10 seconds
    };

    const lock = await bookingLockService.acquireLock(lockParams);
    if (!lock) {
      throw new Error('Unable to acquire booking lock. Please try again.');
    }

    let confirmedBooking;
    try {
      // Create confirmed booking
      confirmedBooking = await Booking.create({
        spaceId: session.spaceId,
        startTime: session.bookingDetails.startTime,
        endTime: session.bookingDetails.endTime,
        status: BookingStatus.CONFIRMED,
        totalCost: session.bookingDetails.totalCost,
        contactInfo: session.guestInfo,
      });

      // Update session with payment details and status
      await GuestBookingSession.findByIdAndUpdate(session._id, {
        status: 'confirmed',
        paymentDetails: {
          paymentIntentId,
          idempotencyKey,
        },
      });
    } finally {
      // Always release the lock
      await bookingLockService.releaseLock(lock);
    }

    const space = await Space.findById(session.spaceId);
    
    return {
      bookingId: confirmedBooking._id!.toString(),
      sessionId,
      status: BookingStatus.CONFIRMED,
      booking: {
        spaceId: session.spaceId.toString(),
        spaceName: space!.name,
        startTime: session.bookingDetails.startTime,
        endTime: session.bookingDetails.endTime,
        totalCost: session.bookingDetails.totalCost,
      },
      guestInfo: session.guestInfo,
      confirmedAt: new Date(),
    };
  }

  /**
   * Get booking session details
   */
  async getBookingSession(sessionId: string): Promise<IGuestBookingSessionDocument | null> {
    return await GuestBookingSession.findOne({ sessionId }).populate('spaceId');
  }

  /**
   * Clean up expired sessions (to be called by job queue)
   */
  async cleanupExpiredSessions(): Promise<{ deletedCount: number }> {
    const result = await GuestBookingSession.deleteMany({
      expiresAt: { $lt: new Date() },
      status: { $in: ['initialized', 'expired'] },
    });

    return { deletedCount: result.deletedCount || 0 };
  }

  /**
   * Cancel a guest booking session
   */
  async cancelBookingSession(sessionId: string): Promise<boolean> {
    const result = await GuestBookingSession.findOneAndUpdate(
      { sessionId, status: 'initialized' },
      { status: 'expired' },
      { new: true }
    );

    return !!result;
  }

  /**
   * Get active sessions for a space (for admin/debug purposes)
   */
  async getActiveSessionsForSpace(spaceId: string): Promise<IGuestBookingSessionDocument[]> {
    return await GuestBookingSession.find({
      spaceId,
      status: { $in: ['initialized', 'payment_pending'] },
      expiresAt: { $gt: new Date() },
    }).sort({ createdAt: -1 });
  }
}

export const guestBookingService = new GuestBookingService();