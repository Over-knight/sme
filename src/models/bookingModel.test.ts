import { Space } from './spaceModel';
import { Booking } from './bookingModel';
import { User } from './userModel';
import { SpaceType, BookingStatus } from '../types/spaceEnums';
import { beforeEach, afterEach, describe, it, expect } from '@jest/globals';

let testSpace: any;
let testUser: any;

beforeEach(async () => {
  // Create test space and user
  testSpace = await Space.create({
    name: 'Test Space',
    type: SpaceType.COWORKING,
    capacity: 20,
    hourly_rate: 25,
  });

  testUser = await User.create({
    name: 'Test User',
    email: 'test@example.com',
    passwordHash: 'hashedpassword',
    isVerified: true,
  });
});

afterEach(async () => {
  await Booking.deleteMany({});
  // Clean up test data created in beforeAll
  await Space.deleteMany({});
  await User.deleteMany({});
});

describe('Booking Model', () => {
  const getValidBookingData = () => {
    const startTime = new Date();
    startTime.setHours(startTime.getHours() + 2); // 2 hours from now
    const endTime = new Date(startTime.getTime() + 2 * 60 * 60 * 1000); // 2 hours duration

    return {
      spaceId: testSpace._id,
      userId: testUser._id,
      startTime,
      endTime,
      status: BookingStatus.PENDING,
      totalCost: 50,
      contactInfo: {
        name: 'John Doe',
        email: 'john@example.com',
        phone: '+1234567890',
      },
    };
  };

  describe('Validation', () => {
    it('should create a booking with valid data', async () => {
      const bookingData = getValidBookingData();
      const booking = await Booking.create(bookingData);

      expect(booking.spaceId.toString()).toBe(testSpace._id.toString());
      expect(booking.userId?.toString()).toBe(testUser._id.toString());
      expect(booking.startTime).toBeInstanceOf(Date);
      expect(booking.endTime).toBeInstanceOf(Date);
      expect(booking.status).toBe(BookingStatus.PENDING);
      expect(booking.totalCost).toBe(50);
      expect(booking.contactInfo.name).toBe('John Doe');
      expect(booking.createdAt).toBeInstanceOf(Date);
      expect(booking.updatedAt).toBeInstanceOf(Date);
    });

    it('should create a booking without userId (for event bookings)', async () => {
      const bookingData = getValidBookingData();
      delete bookingData.userId;

      const booking = await Booking.create(bookingData);
      expect(booking.userId).toBeUndefined();
    });

    it('should fail without required fields', async () => {
      const invalidBooking = {
        spaceId: testSpace._id,
        totalCost: 50,
        // Missing startTime, endTime, contactInfo
      };

      await expect(Booking.create(invalidBooking)).rejects.toThrow();
    });

    it('should validate booking status enum', async () => {
      const bookingData = getValidBookingData();
      (bookingData as any).status = 'invalid_status';

      await expect(Booking.create(bookingData)).rejects.toThrow();
    });

    it('should validate start time is in the future', async () => {
      const bookingData = getValidBookingData();
      bookingData.startTime = new Date(Date.now() - 60 * 60 * 1000); // 1 hour ago

      await expect(Booking.create(bookingData)).rejects.toThrow();
    });

    it('should validate end time is after start time', async () => {
      const bookingData = getValidBookingData();
      bookingData.endTime = new Date(bookingData.startTime.getTime() - 60 * 60 * 1000); // 1 hour before start

      await expect(Booking.create(bookingData)).rejects.toThrow();
    });

    it('should validate total cost is not negative', async () => {
      const bookingData = getValidBookingData();
      bookingData.totalCost = -10;

      await expect(Booking.create(bookingData)).rejects.toThrow();
    });

    it('should validate contact info fields', async () => {
      const bookingData = getValidBookingData();

      // Test invalid email
      bookingData.contactInfo.email = 'invalid-email';
      await expect(Booking.create(bookingData)).rejects.toThrow();

      // Test invalid phone
      bookingData.contactInfo.email = 'valid@example.com';
      bookingData.contactInfo.phone = 'invalid-phone';
      await expect(Booking.create(bookingData)).rejects.toThrow();
    });
  });

  describe('Booking Status', () => {
    it('should create booking with default PENDING status', async () => {
      const bookingData = getValidBookingData();
      delete (bookingData as any).status;

      const booking = await Booking.create(bookingData);
      expect(booking.status).toBe(BookingStatus.PENDING);
    });

    it('should allow all valid booking statuses', async () => {
      const statuses = Object.values(BookingStatus);

      for (const status of statuses) {
        const bookingData = getValidBookingData();
        bookingData.status = status;
        // Adjust start time to avoid conflicts
        bookingData.startTime = new Date(
          Date.now() + (statuses.indexOf(status) + 1) * 60 * 60 * 1000,
        );
        bookingData.endTime = new Date(bookingData.startTime.getTime() + 60 * 60 * 1000);

        const booking = await Booking.create(bookingData);
        expect(booking.status).toBe(status);
      }
    });
  });

  describe('Overlap Prevention', () => {
    it('should prevent overlapping bookings for the same space', async () => {
      const startTime = new Date(Date.now() + 60 * 60 * 1000); // 1 hour from now
      const endTime = new Date(startTime.getTime() + 2 * 60 * 60 * 1000); // 2 hours duration

      // Create first booking
      const firstBooking = await Booking.create({
        spaceId: testSpace._id,
        startTime,
        endTime,
        status: BookingStatus.CONFIRMED,
        totalCost: 50,
        contactInfo: {
          name: 'First User',
          email: 'first@example.com',
          phone: '+1234567890',
        },
      });

      expect(firstBooking).toBeDefined();

      // Try to create overlapping booking
      const overlappingStart = new Date(startTime.getTime() + 30 * 60 * 1000); // 30 minutes after first start
      const overlappingEnd = new Date(endTime.getTime() + 30 * 60 * 1000); // 30 minutes after first end

      const overlappingBookingData = {
        spaceId: testSpace._id,
        startTime: overlappingStart,
        endTime: overlappingEnd,
        status: BookingStatus.PENDING,
        totalCost: 50,
        contactInfo: {
          name: 'Second User',
          email: 'second@example.com',
          phone: '+1234567891',
        },
      };

      await expect(Booking.create(overlappingBookingData)).rejects.toThrow();
    });

    it('should allow overlapping bookings if one is cancelled', async () => {
      const startTime = new Date(Date.now() + 60 * 60 * 1000);
      const endTime = new Date(startTime.getTime() + 2 * 60 * 60 * 1000);

      // Create cancelled booking
      await Booking.create({
        spaceId: testSpace._id,
        startTime,
        endTime,
        status: BookingStatus.CANCELLED,
        totalCost: 50,
        contactInfo: {
          name: 'Cancelled User',
          email: 'cancelled@example.com',
          phone: '+1234567890',
        },
      });

      // Create overlapping booking (should succeed)
      const overlappingBooking = await Booking.create({
        spaceId: testSpace._id,
        startTime: new Date(startTime.getTime() + 30 * 60 * 1000),
        endTime: new Date(endTime.getTime() + 30 * 60 * 1000),
        status: BookingStatus.CONFIRMED,
        totalCost: 50,
        contactInfo: {
          name: 'New User',
          email: 'new@example.com',
          phone: '+1234567891',
        },
      });

      expect(overlappingBooking).toBeDefined();
    });

    it('should allow non-overlapping bookings', async () => {
      const startTime1 = new Date(Date.now() + 60 * 60 * 1000);
      const endTime1 = new Date(startTime1.getTime() + 60 * 60 * 1000);

      const startTime2 = new Date(endTime1.getTime() + 30 * 60 * 1000); // 30 minutes after first ends
      const endTime2 = new Date(startTime2.getTime() + 60 * 60 * 1000);

      const booking1 = await Booking.create({
        spaceId: testSpace._id,
        startTime: startTime1,
        endTime: endTime1,
        status: BookingStatus.CONFIRMED,
        totalCost: 25,
        contactInfo: {
          name: 'User 1',
          email: 'user1@example.com',
          phone: '+1234567890',
        },
      });

      const booking2 = await Booking.create({
        spaceId: testSpace._id,
        startTime: startTime2,
        endTime: endTime2,
        status: BookingStatus.CONFIRMED,
        totalCost: 25,
        contactInfo: {
          name: 'User 2',
          email: 'user2@example.com',
          phone: '+1234567891',
        },
      });

      expect(booking1).toBeDefined();
      expect(booking2).toBeDefined();
    });
  });

  describe('Static Methods', () => {
    it('should check availability correctly', async () => {
      const startTime = new Date(Date.now() + 60 * 60 * 1000);
      const endTime = new Date(startTime.getTime() + 60 * 60 * 1000);

      // Create existing booking
      await Booking.create({
        spaceId: testSpace._id,
        startTime,
        endTime,
        status: BookingStatus.CONFIRMED,
        totalCost: 25,
        contactInfo: {
          name: 'Existing User',
          email: 'existing@example.com',
          phone: '+1234567890',
        },
      });

      // Check availability for overlapping time
      const isAvailable = await Booking.checkAvailability(
        testSpace._id.toString(),
        new Date(startTime.getTime() + 30 * 60 * 1000),
        new Date(endTime.getTime() + 30 * 60 * 1000),
      );

      expect(isAvailable).toBe(false);

      // Check availability for non-overlapping time
      const isAvailableNonOverlap = await Booking.checkAvailability(
        testSpace._id.toString(),
        new Date(endTime.getTime() + 60 * 60 * 1000),
        new Date(endTime.getTime() + 2 * 60 * 60 * 1000),
      );

      expect(isAvailableNonOverlap).toBe(true);
    });
  });

  describe('JSON Transformation', () => {
    it('should transform _id to id in JSON output', async () => {
      const bookingData = getValidBookingData();
      const booking = await Booking.create(bookingData);

      const bookingJson = booking.toJSON();

      expect(bookingJson.id).toBeDefined();
      expect(bookingJson._id).toBeUndefined();
      expect(bookingJson.__v).toBeUndefined();
    });
  });

  describe('Database Operations', () => {
    it('should populate space and user references', async () => {
      const bookingData = getValidBookingData();
      const booking = await Booking.create(bookingData);

      const populatedBooking = await Booking.findById(booking._id)
        .populate('spaceId')
        .populate('userId');

      expect((populatedBooking?.spaceId as any).name).toBe('Test Space');
      expect((populatedBooking?.userId as any).name).toBe('Test User');
    });

    it('should find bookings by space', async () => {
      const bookingData1 = getValidBookingData();
      const bookingData2 = getValidBookingData();
      bookingData2.startTime = new Date(bookingData1.endTime.getTime() + 60 * 60 * 1000);
      bookingData2.endTime = new Date(bookingData2.startTime.getTime() + 60 * 60 * 1000);

      await Booking.create([bookingData1, bookingData2]);

      const spaceBookings = await Booking.find({ spaceId: testSpace._id });
      expect(spaceBookings).toHaveLength(2);
    });

    it('should find bookings by status', async () => {
      const bookingData1 = getValidBookingData();
      bookingData1.status = BookingStatus.CONFIRMED;

      const bookingData2 = getValidBookingData();
      bookingData2.status = BookingStatus.PENDING;
      bookingData2.startTime = new Date(bookingData1.endTime.getTime() + 60 * 60 * 1000);
      bookingData2.endTime = new Date(bookingData2.startTime.getTime() + 60 * 60 * 1000);

      await Booking.create([bookingData1, bookingData2]);

      const confirmedBookings = await Booking.find({ status: BookingStatus.CONFIRMED });
      expect(confirmedBookings).toHaveLength(1);
    });
  });
});
