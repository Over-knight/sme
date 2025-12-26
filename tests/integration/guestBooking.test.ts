import request from 'supertest';
import app from '../../src/index';
import { connectDB } from '../../src/config/db';
import { connectRedis } from '../../src/config/redis';
import { Space, Booking, GuestBookingSession } from '../../src/models';
import { SpaceType, SpaceStatus, BookingStatus } from '../../src/types/spaceEnums';
import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs/promises';

// Global variable to store debug info
let debugInfo = {
  testSpaceId: '',
  unavailableSpaceId: '',
  spaces: [],
  requestPayload: null,
  error: null
};

describe('Guest Booking Integration Tests', () => {
  let testSpaceId: string;
  let unavailableSpaceId: string;

  beforeAll(async () => {
    // Connection is already established in integration.setup.ts
    // Only connect to Redis if needed
    await connectRedis();
    
    // Clean up collections
    await Promise.all([
      Space.deleteMany({}),
      Booking.deleteMany({}),
      GuestBookingSession.deleteMany({}),
    ]);

    // Create test event spaces
    const eventSpace = await Space.create({
      name: 'Test Event Hall',
      type: SpaceType.EVENT,
      capacity: 100,
      hourly_rate: 150,
      daily_rate: 1200, // Adding required daily_rate
      monthly_rate: 28000, // Adding required monthly_rate
      features: ['Projector', 'Sound System', 'Catering Kitchen'],
      status: SpaceStatus.AVAILABLE,
    });
    
    // Save the test space IDs and debug info
    testSpaceId = eventSpace._id.toString();
    debugInfo.testSpaceId = testSpaceId;
    console.log(`Test space created with ID: ${testSpaceId}`);
    
    // Verify the space was created correctly by finding it
    const spaceCheck = await Space.findById(testSpaceId);
    console.log(`Space check by ID: ${spaceCheck ? 'Found' : 'Not found'}`);
    if (spaceCheck) {
      console.log(`Space type: ${spaceCheck.type}, status: ${spaceCheck.status}`);
    }

    const unavailableSpace = await Space.create({
      name: 'Unavailable Event Space',
      type: SpaceType.EVENT,
      capacity: 50,
      hourly_rate: 100,
      daily_rate: 800, // Adding required daily_rate
      monthly_rate: 18000, // Adding required monthly_rate
      features: ['Basic AV'],
      status: SpaceStatus.UNAVAILABLE,
    });
    
    // Save the unavailable space ID and debug info
    unavailableSpaceId = unavailableSpace._id.toString();
    debugInfo.unavailableSpaceId = unavailableSpaceId;
    console.log(`Unavailable space created with ID: ${unavailableSpaceId}`);
    
    // List all spaces for debugging
    const allSpaces = await Space.find({});
    console.log(`Total spaces found: ${allSpaces.length}`);
    debugInfo.spaces = allSpaces.map(s => ({ 
      id: s._id.toString(), 
      name: s.name,
      type: s.type,
      status: s.status
    }));

    testSpaceId = eventSpace._id.toString();
    unavailableSpaceId = unavailableSpace._id.toString();
    
    // Store debug info
    debugInfo.testSpaceId = testSpaceId;
    debugInfo.unavailableSpaceId = unavailableSpaceId;
    
    // Verify that spaces can be found by ID
    const testSpace = await Space.findById(testSpaceId);
    const unavailableSpaceFromDb = await Space.findById(unavailableSpaceId);
    
    debugInfo.spaces = [
      {
        id: testSpaceId,
        found: !!testSpace,
        name: testSpace?.name,
        type: testSpace?.type,
        status: testSpace?.status
      },
      {
        id: unavailableSpaceId,
        found: !!unavailableSpaceFromDb,
        name: unavailableSpaceFromDb?.name,
        type: unavailableSpaceFromDb?.type,
        status: unavailableSpaceFromDb?.status
      }
    ];
    
    // Write debug info to file so we can inspect it
    await fs.writeFile('/tmp/debug-spaces.json', JSON.stringify(debugInfo, null, 2));
  });

  afterAll(async () => {
    await Promise.all([
      Space.deleteMany({}),
      Booking.deleteMany({}),
      GuestBookingSession.deleteMany({}),
    ]);
    await mongoose.connection.close();
  });

  afterEach(async () => {
    // Clean up sessions and bookings after each test
    await Promise.all([
      Booking.deleteMany({}),
      GuestBookingSession.deleteMany({}),
    ]);
  });

  const validGuestInfo = {
    name: 'John Doe',
    email: 'john.doe@example.com',
    phone: '+1234567890',
  };

  describe('POST /api/v1/bookings/events/initialize', () => {
    it('should successfully initialize a guest booking session', async () => {
      const startTime = new Date();
      startTime.setHours(startTime.getHours() + 2); // 2 hours from now
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() + 3); // 3-hour duration

      const payload = {
        spaceId: testSpaceId,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        guestInfo: validGuestInfo,
      };
      
      // Save payload for debugging
      debugInfo.requestPayload = payload;
      await fs.writeFile('/tmp/debug-request.json', JSON.stringify(debugInfo, null, 2));
      
      const response = await request(app)
        .post('/api/v1/bookings/events/initialize')
        .send(payload)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('sessionId');
      expect(response.body.data.booking).toMatchObject({
        spaceId: testSpaceId,
        spaceName: 'Test Event Hall',
        totalCost: 450, // 3 hours * $150
        duration: 3,
      });
      expect(response.body.data.guestInfo).toMatchObject(validGuestInfo);
      expect(response.body.data).toHaveProperty('expiresAt');
      expect(response.body.data.paymentWindow).toBe(15);
    });

    it('should reject booking for unavailable space', async () => {
      const startTime = new Date();
      startTime.setHours(startTime.getHours() + 2);
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() + 1);

      const response = await request(app)
        .post('/api/v1/bookings/events/initialize')
        .send({
          spaceId: unavailableSpaceId,
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
          guestInfo: validGuestInfo,
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('not currently available');
    });

    it('should reject booking for non-existent space', async () => {
      const startTime = new Date();
      startTime.setHours(startTime.getHours() + 2);
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() + 1);

      const nonExistentSpaceId = new mongoose.Types.ObjectId().toString();

      const response = await request(app)
        .post('/api/v1/bookings/events/initialize')
        .send({
          spaceId: nonExistentSpaceId,
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
          guestInfo: validGuestInfo,
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Space not found');
    });

    it('should reject booking with past start time', async () => {
      const startTime = new Date();
      startTime.setHours(startTime.getHours() - 1); // 1 hour ago
      const endTime = new Date();
      endTime.setHours(endTime.getHours() + 1);

      const response = await request(app)
        .post('/api/v1/bookings/events/initialize')
        .send({
          spaceId: testSpaceId,
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
          guestInfo: validGuestInfo,
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('startTime');
    });

    it('should reject booking with end time before start time', async () => {
      const startTime = new Date();
      startTime.setHours(startTime.getHours() + 2);
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() - 1); // Before start time

      const response = await request(app)
        .post('/api/v1/bookings/events/initialize')
        .send({
          spaceId: testSpaceId,
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
          guestInfo: validGuestInfo,
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('endTime');
    });

    it('should reject booking with conflicting existing booking', async () => {
      // Create a confirmed booking
      const startTime = new Date();
      startTime.setHours(startTime.getHours() + 2);
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() + 2);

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

      const response = await request(app)
        .post('/api/v1/bookings/events/initialize')
        .send({
          spaceId: testSpaceId,
          startTime: overlappingStart.toISOString(),
          endTime: overlappingEnd.toISOString(),
          guestInfo: validGuestInfo,
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('not available');
    });

    it('should reject booking with invalid guest info', async () => {
      const startTime = new Date();
      startTime.setHours(startTime.getHours() + 2);
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() + 1);

      const response = await request(app)
        .post('/api/v1/bookings/events/initialize')
        .send({
          spaceId: testSpaceId,
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
          guestInfo: {
            name: '',
            email: 'invalid-email',
            phone: 'invalid-phone',
          },
        })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/bookings/events/confirm', () => {
    let sessionId: string;

    beforeEach(async () => {
      // Create a valid session for confirmation tests
      const startTime = new Date();
      startTime.setHours(startTime.getHours() + 2);
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() + 1);

      const response = await request(app)
        .post('/api/v1/bookings/events/initialize')
        .send({
          spaceId: testSpaceId,
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
          guestInfo: validGuestInfo,
        });

      sessionId = response.body.data.sessionId;
    });

    it('should successfully confirm a guest booking', async () => {
      const paymentIntentId = 'pi_test_' + uuidv4();
      const idempotencyKey = uuidv4();

      const response = await request(app)
        .post('/api/v1/bookings/events/confirm')
        .send({
          sessionId,
          paymentIntentId,
          idempotencyKey,
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('bookingId');
      expect(response.body.data.status).toBe(BookingStatus.CONFIRMED);
      expect(response.body.data.sessionId).toBe(sessionId);
      expect(response.body.data).toHaveProperty('confirmedAt');

      // Verify booking was created
      const booking = await Booking.findById(response.body.data.bookingId);
      expect(booking).toBeTruthy();
      expect(booking?.status).toBe(BookingStatus.CONFIRMED);
    });

    it('should reject confirmation with invalid session ID', async () => {
      const invalidSessionId = uuidv4();
      const paymentIntentId = 'pi_test_' + uuidv4();
      const idempotencyKey = uuidv4();

      const response = await request(app)
        .post('/api/v1/bookings/events/confirm')
        .send({
          sessionId: invalidSessionId,
          paymentIntentId,
          idempotencyKey,
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Booking session not found');
    });

    it('should reject confirmation of already confirmed session', async () => {
      const paymentIntentId = 'pi_test_' + uuidv4();
      const idempotencyKey = uuidv4();

      // Confirm once
      await request(app)
        .post('/api/v1/bookings/events/confirm')
        .send({
          sessionId,
          paymentIntentId,
          idempotencyKey,
        })
        .expect(200);

      // Try to confirm again
      const response = await request(app)
        .post('/api/v1/bookings/events/confirm')
        .send({
          sessionId,
          paymentIntentId: 'pi_test_different',
          idempotencyKey: uuidv4(),
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('confirmed state');
    });

    it('should reject confirmation of expired session', async () => {
      // Manually expire the session
      await GuestBookingSession.findOneAndUpdate(
        { sessionId },
        { expiresAt: new Date(Date.now() - 1000), status: 'expired' }
      );

      const response = await request(app)
        .post('/api/v1/bookings/events/confirm')
        .send({
          sessionId,
          paymentIntentId: 'pi_test_' + uuidv4(),
          idempotencyKey: uuidv4(),
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('expired');
    });
  });

  describe('GET /api/v1/spaces/events/availability', () => {
    it('should get all available event spaces', async () => {
      const response = await request(app)
        .get('/api/v1/spaces/events/availability')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.spaces).toHaveLength(1); // Only available space
      expect(response.body.data.totalSpaces).toBe(1);
      expect(response.body.data.spaces[0]).toMatchObject({
        name: 'Test Event Hall',
        type: SpaceType.EVENT,
        capacity: 100,
        hourlyRate: 150,
      });
    });

    it('should check specific space availability', async () => {
      const startTime = new Date();
      startTime.setHours(startTime.getHours() + 2);
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() + 1);

      const response = await request(app)
        .get('/api/v1/spaces/events/availability')
        .query({
          spaceId: testSpaceId,
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.isAvailable).toBe(true);
      expect(response.body.data.spaceInfo).toMatchObject({
        id: testSpaceId,
        name: 'Test Event Hall',
        type: SpaceType.EVENT,
      });
    });

    it('should return unavailable for conflicting time slots', async () => {
      const startTime = new Date();
      startTime.setHours(startTime.getHours() + 2);
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() + 2);

      // Create conflicting booking
      await Booking.create({
        spaceId: testSpaceId,
        startTime,
        endTime,
        status: BookingStatus.CONFIRMED,
        totalCost: 300,
        contactInfo: validGuestInfo,
      });

      const response = await request(app)
        .get('/api/v1/spaces/events/availability')
        .query({
          spaceId: testSpaceId,
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.isAvailable).toBe(false);
      expect(response.body.data.conflicts).toHaveLength(1);
    });
  });

  describe('GET /api/v1/bookings/events/session/:sessionId', () => {
    let sessionId: string;

    beforeEach(async () => {
      const startTime = new Date();
      startTime.setHours(startTime.getHours() + 2);
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() + 1);

      const response = await request(app)
        .post('/api/v1/bookings/events/initialize')
        .send({
          spaceId: testSpaceId,
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
          guestInfo: validGuestInfo,
        });

      sessionId = response.body.data.sessionId;
    });

    it('should get booking session details', async () => {
      const response = await request(app)
        .get(`/api/v1/bookings/events/session/${sessionId}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.sessionId).toBe(sessionId);
      expect(response.body.data.status).toBe('initialized');
      expect(response.body.data.guestInfo).toMatchObject(validGuestInfo);
      expect(response.body.data).toHaveProperty('remainingMinutes');
      expect(response.body.data.isExpired).toBe(false);
    });

    it('should return 404 for non-existent session', async () => {
      const invalidSessionId = uuidv4();

      const response = await request(app)
        .get(`/api/v1/bookings/events/session/${invalidSessionId}`)
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Booking session not found');
    });
  });

  describe('DELETE /api/v1/bookings/events/session/:sessionId', () => {
    let sessionId: string;

    beforeEach(async () => {
      const startTime = new Date();
      startTime.setHours(startTime.getHours() + 2);
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() + 1);

      const response = await request(app)
        .post('/api/v1/bookings/events/initialize')
        .send({
          spaceId: testSpaceId,
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
          guestInfo: validGuestInfo,
        });

      sessionId = response.body.data.sessionId;
    });

    it('should cancel booking session', async () => {
      const response = await request(app)
        .delete(`/api/v1/bookings/events/session/${sessionId}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.cancelled).toBe(true);

      // Verify session is marked as expired
      const session = await GuestBookingSession.findOne({ sessionId });
      expect(session?.status).toBe('expired');
    });

    it('should return 404 for non-existent session', async () => {
      const invalidSessionId = uuidv4();

      const response = await request(app)
        .delete(`/api/v1/bookings/events/session/${invalidSessionId}`)
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('not found');
    });
  });
});