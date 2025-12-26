
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../../src/index';
import { CoworkingBookingModel, CoworkingBookingType, CoworkingBookingStatus } from '../../src/models/coworkingBookingModel';
import { User } from '../../src/models/userModel';
import { creditService } from '../../src/services/creditService';
import jwt from 'jsonwebtoken';

describe('Coworking Booking API', () => {
  let authToken: string;
  let userId: string;
  let testUser: any;

  beforeAll(async () => {
    // Connection is already established in integration.setup.ts
    // No need to call connectDB() here
  });

  afterAll(async () => {
    // Cleanup is handled by integration.setup.ts
  });

  beforeEach(async () => {
    // Create a test user
    testUser = new User({
      firstName: 'Test',
      lastName: 'User',
      email: 'test@example.com',
      passwordHash: 'hashedpassword',
      oauthProvider: 'local',
      oauthId: 'test123',
      isVerified: true,
      role: 'member',
      isActive: true,
      credits: 100, // Give user some credits for testing
    });
    await testUser.save();
    userId = testUser._id.toString();

    // Generate JWT token
    authToken = jwt.sign({ userId }, process.env.JWT_SECRET || 'test-secret');
  });

  afterEach(async () => {
    // Clean up test data
    await User.deleteMany({ email: 'test@example.com' });
    await CoworkingBookingModel.deleteMany({ user: userId });
  });

  describe('POST /api/v1/bookings/coworking', () => {
    it('should create a day pass booking successfully', async () => {
      const bookingData = {
        bookingType: 'day_pass',
        date: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // Tomorrow
      };

      const response = await request(app)
        .post('/api/v1/bookings/coworking')
        .set('Authorization', `Bearer ${authToken}`)
        .send(bookingData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.bookingType).toBe('day_pass');
      expect(response.body.data.status).toBe('confirmed');
      expect(response.body.data.user).toBe(userId);
    });

    it('should create a monthly booking successfully', async () => {
      const futureDate = new Date();
      futureDate.setMonth(futureDate.getMonth() + 1);
      
      const bookingData = {
        bookingType: 'monthly',
        date: futureDate.toISOString(),
        month: futureDate.getMonth() + 1,
        year: futureDate.getFullYear(),
        paymentIntentId: 'pi_test_123456789',
      };

      const response = await request(app)
        .post('/api/v1/bookings/coworking')
        .set('Authorization', `Bearer ${authToken}`)
        .send(bookingData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.bookingType).toBe('monthly');
      expect(response.body.data.status).toBe('confirmed');
      expect(response.body.data.paymentIntentId).toBe('pi_test_123456789');
    });

    it('should create a booking using credits', async () => {
      const bookingData = {
        bookingType: 'day_pass',
        date: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        useCredits: true,
      };

      const response = await request(app)
        .post('/api/v1/bookings/coworking')
        .set('Authorization', `Bearer ${authToken}`)
        .send(bookingData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.creditsUsed).toBe(10); // Day pass costs 10 credits
    });

    it('should reject booking with insufficient credits', async () => {
      // Set user credits to 0
      await User.findByIdAndUpdate(userId, { credits: 0 });

      const bookingData = {
        bookingType: 'day_pass',
        date: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        useCredits: true,
      };

      const response = await request(app)
        .post('/api/v1/bookings/coworking')
        .set('Authorization', `Bearer ${authToken}`)
        .send(bookingData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('Insufficient credits');
    });

    it('should reject booking without authentication', async () => {
      const bookingData = {
        bookingType: 'day_pass',
        date: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      };

      await request(app)
        .post('/api/v1/bookings/coworking')
        .send(bookingData)
        .expect(401);
    });

    it('should reject booking with invalid data', async () => {
      const bookingData = {
        bookingType: 'invalid_type',
        date: 'invalid-date',
      };

      const response = await request(app)
        .post('/api/v1/bookings/coworking')
        .set('Authorization', `Bearer ${authToken}`)
        .send(bookingData)
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it('should enforce daily booking limits', async () => {
      // Create 5 day pass bookings for the same day
      const bookingDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      
      for (let i = 0; i < 5; i++) {
        await CoworkingBookingModel.create({
          user: userId,
          bookingType: CoworkingBookingType.DAY_PASS,
          bookingDate,
          status: CoworkingBookingStatus.CONFIRMED,
        });
      }

      // Try to create a 6th booking for the same day
      const bookingData = {
        bookingType: 'day_pass',
        date: bookingDate.toISOString(),
      };

      const response = await request(app)
        .post('/api/v1/bookings/coworking')
        .set('Authorization', `Bearer ${authToken}`)
        .send(bookingData)
        .expect(400);

      expect(response.body.message).toContain('Daily booking limit exceeded');
    });
  });

  describe('GET /api/v1/bookings/my-bookings', () => {
    beforeEach(async () => {
      // Create some test bookings
      await CoworkingBookingModel.create([
        {
          user: userId,
          bookingType: CoworkingBookingType.DAY_PASS,
          bookingDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
          status: CoworkingBookingStatus.CONFIRMED,
        },
        {
          user: userId,
          bookingType: CoworkingBookingType.MONTHLY,
          bookingDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          month: new Date().getMonth() + 2,
          year: new Date().getFullYear(),
          status: CoworkingBookingStatus.CONFIRMED,
        },
      ]);
    });

    it('should retrieve user bookings successfully', async () => {
      const response = await request(app)
        .get('/api/v1/bookings/my-bookings')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.bookings).toHaveLength(2);
      expect(response.body.data.pagination.total).toBe(2);
    });

    it('should filter bookings by type', async () => {
      const response = await request(app)
        .get('/api/v1/bookings/my-bookings?bookingType=day_pass')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.bookings).toHaveLength(1);
      expect(response.body.data.bookings[0].bookingType).toBe('day_pass');
    });

    it('should support pagination', async () => {
      const response = await request(app)
        .get('/api/v1/bookings/my-bookings?page=1&limit=1')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.bookings).toHaveLength(1);
      expect(response.body.data.pagination.page).toBe(1);
      expect(response.body.data.pagination.limit).toBe(1);
    });
  });

  describe('PATCH /api/v1/bookings/:id/cancel', () => {
    let bookingId: string;

    beforeEach(async () => {
      const booking = await CoworkingBookingModel.create({
        user: userId,
        bookingType: CoworkingBookingType.DAY_PASS,
        bookingDate: new Date(Date.now() + 48 * 60 * 60 * 1000), // 2 days from now
        status: CoworkingBookingStatus.CONFIRMED,
        creditsUsed: 10,
      });
      bookingId = booking._id.toString();
    });

    it('should cancel booking successfully', async () => {
      const response = await request(app)
        .patch(`/api/v1/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ cancellationReason: 'Change of plans' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('cancelled');
      expect(response.body.data.cancellationReason).toBe('Change of plans');
    });

    it('should refund credits when cancelling', async () => {
      const initialCredits = (await creditService.getUserCredits(userId)).balance;

      await request(app)
        .patch(`/api/v1/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ cancellationReason: 'Change of plans' })
        .expect(200);

      const finalCredits = (await creditService.getUserCredits(userId)).balance;
      expect(finalCredits).toBe(initialCredits + 10); // Credits should be refunded
    });

    it('should reject cancellation less than 24 hours in advance', async () => {
      // Create a booking for tomorrow (less than 24 hours)
      const booking = await CoworkingBookingModel.create({
        user: userId,
        bookingType: CoworkingBookingType.DAY_PASS,
        bookingDate: new Date(Date.now() + 12 * 60 * 60 * 1000), // 12 hours from now
        status: CoworkingBookingStatus.CONFIRMED,
      });

      const response = await request(app)
        .patch(`/api/v1/bookings/${booking._id}/cancel`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ cancellationReason: 'Change of plans' })
        .expect(400);

      expect(response.body.message).toContain('Cannot cancel booking less than 24 hours in advance');
    });

    it('should reject cancellation of non-existent booking', async () => {
      const fakeId = '507f1f77bcf86cd799439011';
      
      const response = await request(app)
        .patch(`/api/v1/bookings/${fakeId}/cancel`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ cancellationReason: 'Change of plans' })
        .expect(400);

      expect(response.body.message).toBe('Booking not found');
    });
  });

  describe('GET /api/v1/bookings/credits', () => {
    it('should retrieve user credits successfully', async () => {
      const response = await request(app)
        .get('/api/v1/bookings/credits')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.balance).toBe(100);
      expect(Array.isArray(response.body.data.history)).toBe(true);
    });
  });

  describe('GET /api/v1/bookings/cost', () => {
    it('should return day pass cost', async () => {
      const response = await request(app)
        .get('/api/v1/bookings/cost?bookingType=day_pass')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.bookingType).toBe('day_pass');
      expect(response.body.data.costInCredits).toBe(10);
    });

    it('should return monthly subscription cost', async () => {
      const response = await request(app)
        .get('/api/v1/bookings/cost?bookingType=monthly')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.bookingType).toBe('monthly');
      expect(response.body.data.costInCredits).toBe(200);
    });

    it('should reject invalid booking type', async () => {
      const response = await request(app)
        .get('/api/v1/bookings/cost?bookingType=invalid')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/v1/bookings/stats', () => {
    beforeEach(async () => {
      // Create some test bookings
      await CoworkingBookingModel.create([
        {
          user: userId,
          bookingType: CoworkingBookingType.DAY_PASS,
          bookingDate: new Date(),
          status: CoworkingBookingStatus.CONFIRMED,
        },
        {
          user: userId,
          bookingType: CoworkingBookingType.DAY_PASS,
          bookingDate: new Date(),
          status: CoworkingBookingStatus.CANCELLED,
        },
        {
          user: userId,
          bookingType: CoworkingBookingType.MONTHLY,
          bookingDate: new Date(),
          month: new Date().getMonth() + 1,
          year: new Date().getFullYear(),
          status: CoworkingBookingStatus.CONFIRMED,
        },
      ]);
    });

    it('should return booking statistics', async () => {
      const response = await request(app)
        .get('/api/v1/bookings/stats')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.totalBookings).toBe(3);
      expect(response.body.data.confirmedBookings).toBe(2);
      expect(response.body.data.cancelledBookings).toBe(1);
      expect(response.body.data.dayPassBookings).toBe(2);
      expect(response.body.data.monthlyBookings).toBe(1);
    });
  });
});
