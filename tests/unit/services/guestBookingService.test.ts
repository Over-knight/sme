import { guestBookingService } from '../../../src/services/guestBookingService';
import { Space, Booking, GuestBookingSession } from '../../../src/models';
import { SpaceType, SpaceStatus, BookingStatus } from '../../../src/types/spaceEnums';
import { connectDB } from '../../../src/config/db';
import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';

describe('GuestBookingService Unit Tests', () => {
  let testSpaceId: string;
  let eventSpace: any;

  beforeAll(async () => {
    await connectDB();
  });

  beforeEach(async () => {
    // Clean up collections
    await Promise.all([
      Space.deleteMany({}),
      Booking.deleteMany({}),
      GuestBookingSession.deleteMany({}),
    ]);

    // Create test event space
    eventSpace = await Space.create({
      name: 'Test Event Hall',
      type: SpaceType.EVENT,
      capacity: 100,
      hourly_rate: 150,
      features: ['Projector', 'Sound System'],
      status: SpaceStatus.AVAILABLE,
    });

    testSpaceId = eventSpace._id.toString();
  });

  afterAll(async () => {
    await Promise.all([
      Space.deleteMany({}),
      Booking.deleteMany({}),
      GuestBookingSession.deleteMany({}),
    ]);
    await mongoose.connection.close();
  });

  const validGuestInfo = {
    name: 'John Doe',
    email: 'john.doe@example.com',
    phone: '+1234567890',
  };

  describe('initializeBooking', () => {
    it('should initialize a booking session successfully', async () => {
      const startTime = new Date();
      startTime.setHours(startTime.getHours() + 2);
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() + 3);

      const result = await guestBookingService.initializeBooking({
        spaceId: testSpaceId,
        startTime,
        endTime,
        guestInfo: validGuestInfo,
      });

      expect(result.sessionId).toBeDefined();
      expect(result.booking).toMatchObject({
        spaceId: testSpaceId,
        spaceName: 'Test Event Hall',
        totalCost: 450, // 3 hours * $150
        duration: 3,
        startTime,
        endTime,
      });
      expect(result.guestInfo).toMatchObject(validGuestInfo);
      expect(result.paymentWindow).toBe(15);
      expect(result.expiresAt).toBeInstanceOf(Date);

      // Verify session was created in database
      const session = await GuestBookingSession.findOne({
        sessionId: result.sessionId,
      });
      expect(session).toBeTruthy();
      expect(session?.status).toBe('initialized');
    });

    it('should throw error for non-existent space', async () => {
      const nonExistentSpaceId = new mongoose.Types.ObjectId().toString();
      const startTime = new Date();
      startTime.setHours(startTime.getHours() + 2);
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() + 1);

      await expect(
        guestBookingService.initializeBooking({
          spaceId: nonExistentSpaceId,
          startTime,
          endTime,
          guestInfo: validGuestInfo,
        })
      ).rejects.toThrow('Space not found');
    });

    it('should throw error for non-event space', async () => {
      // Create a non-event space
      const coworkingSpace = await Space.create({
        name: 'Coworking Space',
        type: SpaceType.COWORKING,
        capacity: 50,
        hourly_rate: 25,
        features: [],
        status: SpaceStatus.AVAILABLE,
      });

      const startTime = new Date();
      startTime.setHours(startTime.getHours() + 2);
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() + 1);

      await expect(
        guestBookingService.initializeBooking({
          spaceId: coworkingSpace._id.toString(),
          startTime,
          endTime,
          guestInfo: validGuestInfo,
        })
      ).rejects.toThrow('Space is not available for event bookings');
    });

    it('should throw error for unavailable space', async () => {
      // Update space status to unavailable
      await Space.findByIdAndUpdate(testSpaceId, {
        status: SpaceStatus.UNAVAILABLE,
      });

      const startTime = new Date();
      startTime.setHours(startTime.getHours() + 2);
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() + 1);

      await expect(
        guestBookingService.initializeBooking({
          spaceId: testSpaceId,
          startTime,
          endTime,
          guestInfo: validGuestInfo,
        })
      ).rejects.toThrow('Space is not currently available');
    });

    it('should throw error for conflicting booking', async () => {
      const startTime = new Date();
      startTime.setHours(startTime.getHours() + 2);
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() + 2);

      // Create existing booking
      await Booking.create({
        spaceId: testSpaceId,
        startTime,
        endTime,
        status: BookingStatus.CONFIRMED,
        totalCost: 300,
        contactInfo: validGuestInfo,
      });

      // Try to book overlapping time
      const overlappingStart = new Date(startTime);
      overlappingStart.setMinutes(overlappingStart.getMinutes() + 30);
      const overlappingEnd = new Date(overlappingStart);
      overlappingEnd.setHours(overlappingEnd.getHours() + 1);

      await expect(
        guestBookingService.initializeBooking({
          spaceId: testSpaceId,
          startTime: overlappingStart,
          endTime: overlappingEnd,
          guestInfo: validGuestInfo,
        })
      ).rejects.toThrow('The requested time slot is not available');
    });
  });

  describe('confirmBooking', () => {
    let sessionId: string;

    beforeEach(async () => {
      const startTime = new Date();
      startTime.setHours(startTime.getHours() + 2);
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() + 1);

      const result = await guestBookingService.initializeBooking({
        spaceId: testSpaceId,
        startTime,
        endTime,
        guestInfo: validGuestInfo,
      });

      sessionId = result.sessionId;
    });

    it('should confirm booking successfully', async () => {
      const paymentIntentId = 'pi_test_' + uuidv4();
      const idempotencyKey = uuidv4();

      const result = await guestBookingService.confirmBooking({
        sessionId,
        paymentIntentId,
        idempotencyKey,
      });

      expect(result.bookingId).toBeDefined();
      expect(result.sessionId).toBe(sessionId);
      expect(result.status).toBe(BookingStatus.CONFIRMED);
      expect(result.confirmedAt).toBeInstanceOf(Date);
      expect(result.guestInfo).toMatchObject(validGuestInfo);

      // Verify booking was created
      const booking = await Booking.findById(result.bookingId);
      expect(booking).toBeTruthy();
      expect(booking?.status).toBe(BookingStatus.CONFIRMED);

      // Verify session was updated
      const session = await GuestBookingSession.findOne({ sessionId });
      expect(session?.status).toBe('confirmed');
      expect(session?.paymentDetails?.paymentIntentId).toBe(paymentIntentId);
      expect(session?.paymentDetails?.idempotencyKey).toBe(idempotencyKey);
    });

    it('should throw error for non-existent session', async () => {
      const nonExistentSessionId = uuidv4();

      await expect(
        guestBookingService.confirmBooking({
          sessionId: nonExistentSessionId,
          paymentIntentId: 'pi_test_123',
          idempotencyKey: uuidv4(),
        })
      ).rejects.toThrow('Booking session not found');
    });

    it('should throw error for already confirmed session', async () => {
      // Confirm the booking first
      await guestBookingService.confirmBooking({
        sessionId,
        paymentIntentId: 'pi_test_first',
        idempotencyKey: uuidv4(),
      });

      // Try to confirm again
      await expect(
        guestBookingService.confirmBooking({
          sessionId,
          paymentIntentId: 'pi_test_second',
          idempotencyKey: uuidv4(),
        })
      ).rejects.toThrow('confirmed state and cannot be confirmed');
    });

    it('should throw error for expired session', async () => {
      // Manually expire the session
      await GuestBookingSession.findOneAndUpdate(
        { sessionId },
        { expiresAt: new Date(Date.now() - 1000) }
      );

      await expect(
        guestBookingService.confirmBooking({
          sessionId,
          paymentIntentId: 'pi_test_123',
          idempotencyKey: uuidv4(),
        })
      ).rejects.toThrow('Booking session has expired');

      // Verify session status was updated to expired
      const session = await GuestBookingSession.findOne({ sessionId });
      expect(session?.status).toBe('expired');
    });
  });

  describe('getBookingSession', () => {
    let sessionId: string;

    beforeEach(async () => {
      const startTime = new Date();
      startTime.setHours(startTime.getHours() + 2);
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() + 1);

      const result = await guestBookingService.initializeBooking({
        spaceId: testSpaceId,
        startTime,
        endTime,
        guestInfo: validGuestInfo,
      });

      sessionId = result.sessionId;
    });

    it('should get booking session successfully', async () => {
      const session = await guestBookingService.getBookingSession(sessionId);

      expect(session).toBeTruthy();
      expect(session?.sessionId).toBe(sessionId);
      expect(session?.status).toBe('initialized');
      expect(session?.guestInfo).toMatchObject(validGuestInfo);
    });

    it('should return null for non-existent session', async () => {
      const nonExistentSessionId = uuidv4();
      const session = await guestBookingService.getBookingSession(
        nonExistentSessionId
      );

      expect(session).toBeNull();
    });
  });

  describe('cleanupExpiredSessions', () => {
    it('should clean up expired sessions', async () => {
      const now = new Date();

      // Create expired sessions
      await GuestBookingSession.create({
        sessionId: uuidv4(),
        spaceId: testSpaceId,
        guestInfo: validGuestInfo,
        bookingDetails: {
          startTime: new Date(now.getTime() + 2 * 60 * 60 * 1000),
          endTime: new Date(now.getTime() + 3 * 60 * 60 * 1000),
          totalCost: 150,
        },
        status: 'initialized',
        expiresAt: new Date(now.getTime() - 10000), // Expired 10 seconds ago
      });

      await GuestBookingSession.create({
        sessionId: uuidv4(),
        spaceId: testSpaceId,
        guestInfo: validGuestInfo,
        bookingDetails: {
          startTime: new Date(now.getTime() + 2 * 60 * 60 * 1000),
          endTime: new Date(now.getTime() + 3 * 60 * 60 * 1000),
          totalCost: 150,
        },
        status: 'expired',
        expiresAt: new Date(now.getTime() - 5000), // Expired 5 seconds ago
      });

      // Create non-expired session
      await GuestBookingSession.create({
        sessionId: uuidv4(),
        spaceId: testSpaceId,
        guestInfo: validGuestInfo,
        bookingDetails: {
          startTime: new Date(now.getTime() + 2 * 60 * 60 * 1000),
          endTime: new Date(now.getTime() + 3 * 60 * 60 * 1000),
          totalCost: 150,
        },
        status: 'initialized',
        expiresAt: new Date(now.getTime() + 10 * 60 * 1000), // Expires in 10 minutes
      });

      const result = await guestBookingService.cleanupExpiredSessions();

      expect(result.deletedCount).toBe(2);

      // Verify only non-expired session remains
      const remainingSessions = await GuestBookingSession.find({});
      expect(remainingSessions).toHaveLength(1);
      expect(remainingSessions[0].expiresAt.getTime()).toBeGreaterThan(
        Date.now()
      );
    });
  });

  describe('cancelBookingSession', () => {
    let sessionId: string;

    beforeEach(async () => {
      const startTime = new Date();
      startTime.setHours(startTime.getHours() + 2);
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() + 1);

      const result = await guestBookingService.initializeBooking({
        spaceId: testSpaceId,
        startTime,
        endTime,
        guestInfo: validGuestInfo,
      });

      sessionId = result.sessionId;
    });

    it('should cancel booking session successfully', async () => {
      const success = await guestBookingService.cancelBookingSession(sessionId);

      expect(success).toBe(true);

      // Verify session status was updated
      const session = await GuestBookingSession.findOne({ sessionId });
      expect(session?.status).toBe('expired');
    });

    it('should return false for non-existent session', async () => {
      const nonExistentSessionId = uuidv4();
      const success = await guestBookingService.cancelBookingSession(
        nonExistentSessionId
      );

      expect(success).toBe(false);
    });

    it('should return false for already confirmed session', async () => {
      // Confirm the session first
      await guestBookingService.confirmBooking({
        sessionId,
        paymentIntentId: 'pi_test_123',
        idempotencyKey: uuidv4(),
      });

      // Try to cancel
      const success = await guestBookingService.cancelBookingSession(sessionId);

      expect(success).toBe(false);

      // Verify session remains confirmed
      const session = await GuestBookingSession.findOne({ sessionId });
      expect(session?.status).toBe('confirmed');
    });
  });

  describe('getActiveSessionsForSpace', () => {
    beforeEach(async () => {
      const now = new Date();

      // Create active sessions
      await GuestBookingSession.create({
        sessionId: uuidv4(),
        spaceId: testSpaceId,
        guestInfo: validGuestInfo,
        bookingDetails: {
          startTime: new Date(now.getTime() + 2 * 60 * 60 * 1000),
          endTime: new Date(now.getTime() + 3 * 60 * 60 * 1000),
          totalCost: 150,
        },
        status: 'initialized',
        expiresAt: new Date(now.getTime() + 15 * 60 * 1000),
      });

      await GuestBookingSession.create({
        sessionId: uuidv4(),
        spaceId: testSpaceId,
        guestInfo: validGuestInfo,
        bookingDetails: {
          startTime: new Date(now.getTime() + 4 * 60 * 60 * 1000),
          endTime: new Date(now.getTime() + 5 * 60 * 60 * 1000),
          totalCost: 150,
        },
        status: 'payment_pending',
        expiresAt: new Date(now.getTime() + 10 * 60 * 1000),
      });

      // Create expired session (should not be included)
      await GuestBookingSession.create({
        sessionId: uuidv4(),
        spaceId: testSpaceId,
        guestInfo: validGuestInfo,
        bookingDetails: {
          startTime: new Date(now.getTime() + 2 * 60 * 60 * 1000),
          endTime: new Date(now.getTime() + 3 * 60 * 60 * 1000),
          totalCost: 150,
        },
        status: 'initialized',
        expiresAt: new Date(now.getTime() - 5000), // Expired
      });

      // Create confirmed session (should not be included)
      await GuestBookingSession.create({
        sessionId: uuidv4(),
        spaceId: testSpaceId,
        guestInfo: validGuestInfo,
        bookingDetails: {
          startTime: new Date(now.getTime() + 2 * 60 * 60 * 1000),
          endTime: new Date(now.getTime() + 3 * 60 * 60 * 1000),
          totalCost: 150,
        },
        status: 'confirmed',
        expiresAt: new Date(now.getTime() + 15 * 60 * 1000),
      });
    });

    it('should get active sessions for space', async () => {
      const sessions = await guestBookingService.getActiveSessionsForSpace(
        testSpaceId
      );

      expect(sessions).toHaveLength(2);
      expect(sessions.every(session => 
        ['initialized', 'payment_pending'].includes(session.status)
      )).toBe(true);
      expect(sessions.every(session => 
        session.expiresAt.getTime() > Date.now()
      )).toBe(true);
    });
  });
});