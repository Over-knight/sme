import { Request, Response } from 'express';
import { guestBookingService } from '../services/guestBookingService';
import { availabilityService } from '../services/availabilityService';
import { Space } from '../models/spaceModel';
import { SpaceType } from '../types/spaceEnums';
import { sendSuccess, sendError } from '../utils/response';

/**
 * Initialize a guest booking session
 * POST /api/bookings/events/initialize
 */
export const initializeGuestBooking = async (req: Request, res: Response): Promise<void> => {
  try {
    const { spaceId, startTime, endTime, guestInfo } = req.body;

    // Basic validation
    if (!spaceId || !startTime || !endTime || !guestInfo) {
      sendError(res, 'Missing required fields', 400);
      return;
    }

    if (!guestInfo.name || !guestInfo.email || !guestInfo.phone) {
      sendError(res, 'Guest information (name, email, phone) is required', 400);
      return;
    }

    // Parse dates
    const parsedStartTime = new Date(startTime);
    const parsedEndTime = new Date(endTime);

    if (isNaN(parsedStartTime.getTime()) || isNaN(parsedEndTime.getTime())) {
      sendError(res, 'Invalid date format', 400);
      return;
    }

    if (parsedStartTime <= new Date()) {
      sendError(res, 'Start time must be in the future', 400);
      return;
    }

    if (parsedEndTime <= parsedStartTime) {
      sendError(res, 'End time must be after start time', 400);
      return;
    }

    // Initialize booking
    const result = await guestBookingService.initializeBooking({
      spaceId,
      startTime: parsedStartTime,
      endTime: parsedEndTime,
      guestInfo,
    });

    sendSuccess(res, 'Booking session initialized successfully', result, 201);
  } catch (error) {
    console.error('Initialize guest booking error:', error);
    const message = error instanceof Error ? error.message : 'Failed to initialize booking';
    sendError(res, message, 400);
  }
};

/**
 * Confirm a guest booking after payment
 * POST /api/bookings/events/confirm
 */
export const confirmGuestBooking = async (req: Request, res: Response): Promise<void> => {
  try {
    const { sessionId, paymentIntentId, idempotencyKey } = req.body;

    // Basic validation
    if (!sessionId || !paymentIntentId || !idempotencyKey) {
      sendError(res, 'Missing required fields: sessionId, paymentIntentId, idempotencyKey', 400);
      return;
    }

    // Confirm booking
    const result = await guestBookingService.confirmBooking({
      sessionId,
      paymentIntentId,
      idempotencyKey,
    });

    sendSuccess(res, 'Booking confirmed successfully', result);
  } catch (error) {
    console.error('Confirm guest booking error:', error);
    const message = error instanceof Error ? error.message : 'Failed to confirm booking';
    sendError(res, message, 400);
  }
};

/**
 * Get space availability for events
 * GET /api/spaces/events/availability
 */
export const getEventSpaceAvailability = async (req: Request, res: Response): Promise<void> => {
  try {
    const { spaceId, startTime, endTime, date } = req.query;

    // If checking specific slot availability
    if (spaceId && startTime && endTime) {
      const parsedStartTime = new Date(startTime as string);
      const parsedEndTime = new Date(endTime as string);

      if (isNaN(parsedStartTime.getTime()) || isNaN(parsedEndTime.getTime())) {
        sendError(res, 'Invalid date format', 400);
        return;
      }

      const availabilityResult = await availabilityService.checkTimeSlotAvailability(
        spaceId as string,
        parsedStartTime,
        parsedEndTime
      );

      sendSuccess(res, 'Availability checked successfully', availabilityResult);
      return;
    }

    // Get all available event spaces for a specific date
    if (date) {
      const targetDate = new Date(date as string);
      if (isNaN(targetDate.getTime())) {
        sendError(res, 'Invalid date format', 400);
        return;
      }

      // Get all event spaces
      const eventSpaces = await Space.find({
        type: SpaceType.EVENT,
        status: 'available',
      }).select('name type capacity hourly_rate features');

      // Get availability for each space for the entire day
      const spacesWithAvailability = await Promise.all(
        eventSpaces.map(async (space) => {
          const dayStart = new Date(targetDate);
          dayStart.setHours(0, 0, 0, 0);
          const dayEnd = new Date(targetDate);
          dayEnd.setHours(23, 59, 59, 999);

          const availabilityResult = await availabilityService.checkTimeSlotAvailability(
            space._id!.toString(),
            dayStart,
            dayEnd
          );

          return {
            id: space._id,
            name: space.name,
            type: space.type,
            capacity: space.capacity,
            hourlyRate: space.hourly_rate,
            features: space.features,
            availability: availabilityResult.availableSlots || [],
            hasAvailability: availabilityResult.isAvailable,
          };
        })
      );

      sendSuccess(res, 'Event spaces availability retrieved successfully', {
        date: targetDate,
        spaces: spacesWithAvailability,
        totalSpaces: spacesWithAvailability.length,
        availableSpaces: spacesWithAvailability.filter(space => space.hasAvailability).length,
      });
      return;
    }

    // Default: Get all event spaces with basic info
    const eventSpaces = await Space.find({
      type: SpaceType.EVENT,
      status: 'available',
    }).select('name type capacity hourly_rate features');

    // Transform the data to match expected format
    const transformedSpaces = eventSpaces.map(space => ({
      id: space._id,
      name: space.name,
      type: space.type,
      capacity: space.capacity,
      hourlyRate: space.hourly_rate,
      features: space.features,
    }));

    sendSuccess(res, 'Event spaces retrieved successfully', {
      spaces: transformedSpaces,
      totalSpaces: transformedSpaces.length,
    });
  } catch (error) {
    console.error('Get event space availability error:', error);
    const message = error instanceof Error ? error.message : 'Failed to get availability';
    sendError(res, message, 400);
  }
};

/**
 * Get booking session details (for checking status)
 * GET /api/bookings/events/session/:sessionId
 */
export const getBookingSession = async (req: Request, res: Response): Promise<void> => {
  try {
    const { sessionId } = req.params;

    if (!sessionId) {
      sendError(res, 'Session ID is required', 400);
      return;
    }

    const session = await guestBookingService.getBookingSession(sessionId);
    if (!session) {
      sendError(res, 'Booking session not found', 404);
      return;
    }

    // Calculate remaining time
    const now = new Date();
    const remainingTime = Math.max(0, session.expiresAt.getTime() - now.getTime());
    const remainingMinutes = Math.floor(remainingTime / (1000 * 60));

    const response = {
      sessionId: session.sessionId,
      status: session.status,
      space: {
        id: session.spaceId,
        name: (session.spaceId as any).name, // populated field
      },
      bookingDetails: session.bookingDetails,
      guestInfo: session.guestInfo,
      expiresAt: session.expiresAt,
      remainingMinutes,
      isExpired: remainingTime <= 0,
      createdAt: session.createdAt,
    };

    sendSuccess(res, 'Booking session details retrieved successfully', response);
  } catch (error) {
    console.error('Get booking session error:', error);
    const message = error instanceof Error ? error.message : 'Failed to get booking session';
    sendError(res, message, 400);
  }
};

/**
 * Cancel a booking session
 * DELETE /api/bookings/events/session/:sessionId
 */
export const cancelBookingSession = async (req: Request, res: Response): Promise<void> => {
  try {
    const { sessionId } = req.params;

    if (!sessionId) {
      sendError(res, 'Session ID is required', 400);
      return;
    }

    const success = await guestBookingService.cancelBookingSession(sessionId);
    if (!success) {
      sendError(res, 'Booking session not found or cannot be cancelled', 404);
      return;
    }

    sendSuccess(res, 'Booking session cancelled successfully', { sessionId, cancelled: true });
  } catch (error) {
    console.error('Cancel booking session error:', error);
    const message = error instanceof Error ? error.message : 'Failed to cancel booking session';
    sendError(res, message, 400);
  }
};