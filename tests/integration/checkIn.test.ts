import request from 'supertest';
import app from '../../src/index';
import { connectRedis } from '../../src/config/redis';
import { User } from '../../src/models/userModel';
import { Space } from '../../src/models/spaceModel';
import { Booking } from '../../src/models/bookingModel';
import { CheckIn } from '../../src/models/checkInModel';
import jwt from 'jsonwebtoken';
import { SpaceType, SpaceStatus, BookingStatus } from '../../src/types/spaceEnums';

describe('Check-In/Check-Out System Integration Tests', () => {
  let authToken: string;
  let userId: string;
  let spaceId: string;
  let bookingId: string;

  beforeAll(async () => {
    // Connection is already established in integration.setup.ts
    // Only connect to Redis if needed
    await connectRedis();
    
    await User.deleteMany({});
    await Space.deleteMany({});
    await Booking.deleteMany({});
    await CheckIn.deleteMany({});

    // Create test user
    const user = await User.create({
      name: 'Test User',
      email: 'checkin@test.com',
      passwordHash: 'hashedPassword123!',
      phoneNumber: '+1234567890',
      role: 'member',
      isActive: true,
      emailVerified: true,
    });
    userId = user._id.toString();

    // Generate auth token
    authToken = jwt.sign({ userId: user._id }, process.env.JWT_SECRET || 'test-secret', {
      expiresIn: '1d',
    });

    // Create test space
    const space = await Space.create({
      name: 'Test Coworking Space',
      type: SpaceType.COWORKING,
      capacity: 20,
      hourly_rate: 10,
      daily_rate: 80,
      monthly_rate: 1500,
      features: ['WiFi', 'Coffee'],
      status: SpaceStatus.AVAILABLE,
    });
    spaceId = space._id.toString();

    // Create test booking with times that allow immediate check-in
    // Bypass validation by using collection directly
    const now = new Date();
    const startTime = new Date(now.getTime() - 1000 * 60 * 30); // 30 min ago
    const endTime = new Date(now.getTime() + 1000 * 60 * 60 * 2); // 2 hours from now

    const bookingData = {
      spaceId: space._id,
      userId: user._id,
      startTime,
      endTime,
      status: BookingStatus.CONFIRMED,
      totalCost: 30,
      contactInfo: {
        name: 'Test User',
        email: 'checkin@test.com',
        phone: '+1234567890',
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    
    const result = await Booking.collection.insertOne(bookingData);
    bookingId = result.insertedId.toString();
  });

  afterAll(async () => {
    await User.deleteMany({});
    await Space.deleteMany({});
    await Booking.deleteMany({});
    await CheckIn.deleteMany({});
  });

  describe('POST /api/v1/check-in/:spaceId', () => {
    it('should successfully check in with valid booking', async () => {
      const response = await request(app)
        .post(`/api/v1/check-in/${spaceId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          bookingId,
          method: 'api',
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('checkInTime');
      expect(response.body.data.checkInMethod).toBe('api');
      expect(response.body.data.spaceId).toBe(spaceId);
    });

    it('should fail to check in twice without checking out', async () => {
      const response = await request(app)
        .post(`/api/v1/check-in/${spaceId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          bookingId,
          method: 'api',
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('already checked in');
    });

    it('should fail without authentication', async () => {
      const response = await request(app)
        .post(`/api/v1/check-in/${spaceId}`)
        .send({
          bookingId,
        });

      expect(response.status).toBe(401);
    });

    it('should fail with invalid space ID', async () => {
      const response = await request(app)
        .post('/api/v1/check-in/507f1f77bcf86cd799439011')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          bookingId,
        });

      expect(response.status).toBe(400);
    });
  });

  describe('POST /api/v1/check-out/:spaceId', () => {
    it('should successfully check out', async () => {
      const response = await request(app)
        .post(`/api/v1/check-out/${spaceId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          method: 'api',
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('checkOutTime');
      expect(response.body.data.checkOutMethod).toBe('api');
    });

    it('should fail to check out when not checked in', async () => {
      const response = await request(app)
        .post(`/api/v1/check-out/${spaceId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          method: 'api',
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('No active check-in found');
    });

    it('should fail without authentication', async () => {
      const response = await request(app).post(`/api/v1/check-out/${spaceId}`).send({
        method: 'api',
      });

      expect(response.status).toBe(401);
    });
  });

  describe('GET /api/v1/spaces/:id/current-occupancy', () => {
    beforeEach(async () => {
      await CheckIn.deleteMany({});
    });

    it('should return current occupancy for a space', async () => {
      // Check in a user
      await CheckIn.create({
        bookingId,
        userId,
        spaceId,
        checkInTime: new Date(),
        checkInMethod: 'api',
      });

      const response = await request(app).get(`/api/v1/spaces/${spaceId}/current-occupancy`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.spaceId).toBe(spaceId);
      expect(response.body.data.currentOccupancy).toBe(1);
      expect(response.body.data.capacity).toBe(20);
      expect(response.body.data.checkedInUsers).toHaveLength(1);
    });

    it('should return zero occupancy when no one is checked in', async () => {
      const response = await request(app).get(`/api/v1/spaces/${spaceId}/current-occupancy`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.currentOccupancy).toBe(0);
      expect(response.body.data.checkedInUsers).toHaveLength(0);
    });
  });

  describe('GET /api/v1/spaces/:id/usage-analytics', () => {
    beforeEach(async () => {
      await CheckIn.deleteMany({});
    });

    it('should return usage analytics for a space', async () => {
      // Create some check-in records
      const checkInTime = new Date();
      const checkOutTime = new Date(checkInTime.getTime() + 1000 * 60 * 60); // 1 hour later

      await CheckIn.create({
        bookingId,
        userId,
        spaceId,
        checkInTime,
        checkOutTime,
        checkInMethod: 'api',
        checkOutMethod: 'api',
      });

      const response = await request(app).get(`/api/v1/spaces/${spaceId}/usage-analytics`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('totalCheckIns');
      expect(response.body.data).toHaveProperty('averageDuration');
      expect(response.body.data).toHaveProperty('peakHours');
      expect(response.body.data).toHaveProperty('dailyUsage');
      expect(response.body.data).toHaveProperty('autoCheckOutCount');
    });

    it('should filter analytics by date range', async () => {
      const startDate = new Date('2024-01-01');
      const endDate = new Date('2024-12-31');

      const response = await request(app)
        .get(`/api/v1/spaces/${spaceId}/usage-analytics`)
        .query({
          startDate: startDate.toISOString(),
          endDate: endDate.toISOString(),
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe('POST /api/v1/nfc/verify/:spaceId', () => {
    it('should verify NFC tag', async () => {
      const response = await request(app)
        .post(`/api/v1/nfc/verify/${spaceId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          nfcTagId: 'NFC123456',
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('valid');
    });

    it('should fail without NFC tag ID', async () => {
      const response = await request(app)
        .post(`/api/v1/nfc/verify/${spaceId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({});

      expect(response.status).toBe(400);
    });
  });

  describe('POST /api/v1/qr/verify/:spaceId', () => {
    it('should verify QR code', async () => {
      const response = await request(app)
        .post(`/api/v1/qr/verify/${spaceId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          qrCodeId: 'QR123456',
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('valid');
    });

    it('should fail without QR code ID', async () => {
      const response = await request(app)
        .post(`/api/v1/qr/verify/${spaceId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({});

      expect(response.status).toBe(400);
    });
  });

  describe('GET /api/v1/check-in/history', () => {
    beforeEach(async () => {
      await CheckIn.deleteMany({});
    });

    it('should return user check-in history', async () => {
      // Create check-in history
      await CheckIn.create({
        bookingId,
        userId,
        spaceId,
        checkInTime: new Date(),
        checkOutTime: new Date(),
        checkInMethod: 'api',
        checkOutMethod: 'api',
      });

      const response = await request(app)
        .get('/api/v1/check-in/history')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('should fail without authentication', async () => {
      const response = await request(app).get('/api/v1/check-in/history');

      expect(response.status).toBe(401);
    });
  });
});
