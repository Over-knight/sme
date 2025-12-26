import { BookingService, CreateBookingParams, UpdateBookingParams } from '../../../src/services/bookingService';
import { Booking } from '../../../src/models/bookingModel';
import { Space } from '../../../src/models/spaceModel';
import { BookingStatus, SpaceType } from '../../../src/types/spaceEnums';
import { bookingValidator } from '../../../src/validators/bookingValidator';
import { availabilityService } from '../../../src/services/availabilityService';
import { bookingLockService } from '../../../src/services/bookingLockService';
import mongoose from 'mongoose';

// Mock all dependencies
jest.mock('../../../src/models/bookingModel');
jest.mock('../../../src/models/spaceModel');
jest.mock('../../../src/validators/bookingValidator');
jest.mock('../../../src/services/availabilityService');
jest.mock('../../../src/services/bookingLockService');

const MockedBooking = Booking as jest.Mocked<typeof Booking>;
const MockedSpace = Space as jest.Mocked<typeof Space>;
const MockedBookingValidator = bookingValidator as jest.Mocked<typeof bookingValidator>;
const MockedAvailabilityService = availabilityService as jest.Mocked<typeof availabilityService>;
const MockedBookingLockService = bookingLockService as jest.Mocked<typeof bookingLockService>;

describe('BookingService', () => {
  let service: BookingService;
  let mockSpace: any;
  let mockBooking: any;
  let mockLockInfo: any;

  beforeEach(() => {
    service = new BookingService();
    jest.clearAllMocks();

    mockSpace = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Test Space',
      type: SpaceType.EVENT,
      capacity: 50,
      hourly_rate: 100,
    };

    mockBooking = {
      _id: new mongoose.Types.ObjectId(),
      spaceId: mockSpace._id,
      userId: new mongoose.Types.ObjectId(),
      startTime: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000), // 15 days from now
      endTime: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000), // 3 hours later
      status: BookingStatus.PENDING,
      totalCost: 300,
      contactInfo: {
        name: 'John Doe',
        email: 'john@example.com',
        phone: '+1234567890',
      },
      save: jest.fn(),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    mockBooking.save.mockResolvedValue(mockBooking);

    mockLockInfo = {
      lockId: 'test-lock-id',
      resourceId: 'booking_lock:test',
      acquiredAt: new Date(),
      expiresAt: new Date(Date.now() + 30000),
      ttl: 30000,
    };
  });

  describe('createBooking', () => {
    let createParams: CreateBookingParams;

    beforeEach(() => {
      createParams = {
        spaceId: mockSpace._id.toString(),
        userId: mockBooking.userId.toString(),
        startTime: mockBooking.startTime,
        endTime: mockBooking.endTime,
        contactInfo: mockBooking.contactInfo,
      };
    });

    it('should successfully create a booking', async () => {
      MockedBookingLockService.acquireLock.mockResolvedValue(mockLockInfo);
      MockedBookingLockService.releaseLock.mockResolvedValue(true);
      MockedBookingValidator.validateBooking.mockResolvedValue({
        isValid: true,
        errors: [],
      });
      MockedAvailabilityService.checkTimeSlotAvailability.mockResolvedValue({
        isAvailable: true,
        conflicts: [],
        spaceInfo: {
          id: mockSpace._id.toString(),
          name: mockSpace.name,
          type: mockSpace.type,
          capacity: mockSpace.capacity,
        },
      });
      MockedSpace.findById.mockResolvedValue(mockSpace);
      MockedBooking.mockImplementation(() => mockBooking);

      const result = await service.createBooking(createParams);

      expect(result).toMatchObject({
        id: mockBooking._id.toString(),
        spaceId: mockBooking.spaceId.toString(),
        userId: mockBooking.userId.toString(),
        startTime: mockBooking.startTime,
        endTime: mockBooking.endTime,
        status: BookingStatus.PENDING,
        totalCost: 300,
        contactInfo: mockBooking.contactInfo,
        spaceInfo: {
          id: mockSpace._id.toString(),
          name: mockSpace.name,
          type: mockSpace.type,
          capacity: mockSpace.capacity,
        },
      });

      expect(MockedBookingLockService.acquireLock).toHaveBeenCalledWith({
        spaceId: createParams.spaceId,
        startTime: createParams.startTime,
        endTime: createParams.endTime,
        userId: createParams.userId,
      });
      expect(MockedBookingLockService.releaseLock).toHaveBeenCalledWith(mockLockInfo);
    });

    it('should fail when unable to acquire lock', async () => {
      MockedBookingLockService.acquireLock.mockResolvedValue(null);

      await expect(service.createBooking(createParams)).rejects.toThrow(
        'Unable to acquire booking lock'
      );
    });

    it('should fail when validation fails', async () => {
      MockedBookingLockService.acquireLock.mockResolvedValue(mockLockInfo);
      MockedBookingLockService.releaseLock.mockResolvedValue(true);
      MockedBookingValidator.validateBooking.mockResolvedValue({
        isValid: false,
        errors: [
          {
            code: 'INSUFFICIENT_ADVANCE_BOOKING',
            message: 'Event bookings must be made at least 2 weeks in advance',
            field: 'startTime',
          },
        ],
      });

      await expect(service.createBooking(createParams)).rejects.toThrow(
        'Booking validation failed'
      );
    });

    it('should fail when space is not available', async () => {
      MockedBookingLockService.acquireLock.mockResolvedValue(mockLockInfo);
      MockedBookingLockService.releaseLock.mockResolvedValue(true);
      MockedBookingValidator.validateBooking.mockResolvedValue({
        isValid: true,
        errors: [],
      });
      MockedAvailabilityService.checkTimeSlotAvailability.mockResolvedValue({
        isAvailable: false,
        conflicts: [mockBooking],
        spaceInfo: {
          id: mockSpace._id.toString(),
          name: mockSpace.name,
          type: mockSpace.type,
          capacity: mockSpace.capacity,
        },
      });

      await expect(service.createBooking(createParams)).rejects.toThrow(
        'Space is no longer available'
      );
    });

    it('should always release lock even when errors occur', async () => {
      MockedBookingLockService.acquireLock.mockResolvedValue(mockLockInfo);
      MockedBookingLockService.releaseLock.mockResolvedValue(true);
      MockedBookingValidator.validateBooking.mockRejectedValue(new Error('Validation error'));

      await expect(service.createBooking(createParams)).rejects.toThrow();

      expect(MockedBookingLockService.releaseLock).toHaveBeenCalledWith(mockLockInfo);
    });
  });

  describe('updateBooking', () => {
    const updateParams: UpdateBookingParams = {
      startTime: new Date(Date.now() + 16 * 24 * 60 * 60 * 1000),
      endTime: new Date(Date.now() + 16 * 24 * 60 * 60 * 1000 + 4 * 60 * 60 * 1000),
    };

    it('should successfully update a booking with time changes', async () => {
      MockedBooking.findById.mockResolvedValue(mockBooking);
      MockedBookingLockService.acquireLock.mockResolvedValue(mockLockInfo);
      MockedBookingLockService.releaseLock.mockResolvedValue(true);
      MockedBookingValidator.validateBooking.mockResolvedValue({
        isValid: true,
        errors: [],
      });
      MockedAvailabilityService.checkTimeSlotAvailability.mockResolvedValue({
        isAvailable: true,
        conflicts: [],
        spaceInfo: {
          id: mockSpace._id.toString(),
          name: mockSpace.name,
          type: mockSpace.type,
          capacity: mockSpace.capacity,
        },
      });
      MockedSpace.findById.mockResolvedValue(mockSpace);
      mockBooking.save = jest.fn().mockResolvedValue(mockBooking);

      const result = await service.updateBooking(mockBooking._id.toString(), updateParams);

      expect(mockBooking.startTime).toBe(updateParams.startTime);
      expect(mockBooking.endTime).toBe(updateParams.endTime);
      expect(mockBooking.save).toHaveBeenCalled();
      expect(result.startTime).toBe(updateParams.startTime);
      expect(result.endTime).toBe(updateParams.endTime);
    });

    it('should successfully update a booking without time changes', async () => {
      const updateParamsNoTime: UpdateBookingParams = {
        contactInfo: {
          name: 'Jane Doe',
          email: 'jane@example.com',
          phone: '+0987654321',
        },
        status: BookingStatus.CONFIRMED,
      };

      MockedBooking.findById.mockResolvedValue(mockBooking);
      MockedSpace.findById.mockResolvedValue(mockSpace);
      mockBooking.save = jest.fn().mockResolvedValue(mockBooking);

      const result = await service.updateBooking(mockBooking._id.toString(), updateParamsNoTime);

      expect(mockBooking.contactInfo).toBe(updateParamsNoTime.contactInfo);
      expect(mockBooking.status).toBe(updateParamsNoTime.status);
      expect(result.contactInfo).toBe(updateParamsNoTime.contactInfo);
      expect(result.status).toBe(updateParamsNoTime.status);
    });

    it('should fail when booking is not found', async () => {
      MockedBooking.findById.mockResolvedValue(null);

      await expect(service.updateBooking('nonexistent-id', updateParams)).rejects.toThrow(
        'Booking not found'
      );
    });

    it('should fail when unable to acquire lock for new time slot', async () => {
      MockedBooking.findById.mockResolvedValue(mockBooking);
      MockedBookingLockService.acquireLock.mockResolvedValue(null);

      await expect(service.updateBooking(mockBooking._id.toString(), updateParams)).rejects.toThrow(
        'Unable to acquire booking lock for the new time slot'
      );
    });
  });

  describe('cancelBooking', () => {
    it('should successfully cancel a booking', async () => {
      MockedBooking.findById.mockResolvedValue(mockBooking);
      MockedSpace.findById.mockResolvedValue(mockSpace);
      mockBooking.save = jest.fn().mockResolvedValue(mockBooking);

      const result = await service.cancelBooking(mockBooking._id.toString());

      expect(mockBooking.status).toBe(BookingStatus.CANCELLED);
      expect(mockBooking.save).toHaveBeenCalled();
      expect(result.status).toBe(BookingStatus.CANCELLED);
    });

    it('should fail when booking is not found', async () => {
      MockedBooking.findById.mockResolvedValue(null);

      await expect(service.cancelBooking('nonexistent-id')).rejects.toThrow(
        'Booking not found'
      );
    });

    it('should fail when booking is already cancelled', async () => {
      const cancelledBooking = { ...mockBooking, status: BookingStatus.CANCELLED };
      MockedBooking.findById.mockResolvedValue(cancelledBooking);

      await expect(service.cancelBooking(mockBooking._id.toString())).rejects.toThrow(
        'Booking is already cancelled'
      );
    });

    it('should fail when booking is completed', async () => {
      const completedBooking = { ...mockBooking, status: BookingStatus.COMPLETED };
      MockedBooking.findById.mockResolvedValue(completedBooking);

      await expect(service.cancelBooking(mockBooking._id.toString())).rejects.toThrow(
        'Cannot cancel a completed booking'
      );
    });
  });

  describe('getBookingById', () => {
    it('should successfully get a booking by ID', async () => {
      MockedBooking.findById.mockResolvedValue(mockBooking);
      MockedSpace.findById.mockResolvedValue(mockSpace);

      const result = await service.getBookingById(mockBooking._id.toString());

      expect(result).toMatchObject({
        id: mockBooking._id.toString(),
        spaceId: mockBooking.spaceId.toString(),
        userId: mockBooking.userId.toString(),
        startTime: mockBooking.startTime,
        endTime: mockBooking.endTime,
        status: mockBooking.status,
        totalCost: mockBooking.totalCost,
        contactInfo: mockBooking.contactInfo,
        spaceInfo: {
          id: mockSpace._id.toString(),
          name: mockSpace.name,
          type: mockSpace.type,
          capacity: mockSpace.capacity,
        },
      });
    });

    it('should fail when booking is not found', async () => {
      MockedBooking.findById.mockResolvedValue(null);

      await expect(service.getBookingById('nonexistent-id')).rejects.toThrow(
        'Booking not found'
      );
    });

    it('should fail when space is not found', async () => {
      MockedBooking.findById.mockResolvedValue(mockBooking);
      MockedSpace.findById.mockResolvedValue(null);

      await expect(service.getBookingById(mockBooking._id.toString())).rejects.toThrow(
        'Space not found'
      );
    });
  });

  describe('searchBookings', () => {
    it('should search bookings with default pagination', async () => {
      const bookings = [mockBooking];
      MockedBooking.find.mockReturnValue({
        sort: jest.fn().mockReturnValue({
          skip: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              lean: jest.fn().mockResolvedValue(bookings),
            }),
          }),
        }),
      } as any);
      MockedBooking.countDocuments.mockResolvedValue(1);
      MockedSpace.find.mockReturnValue({
        lean: jest.fn().mockResolvedValue([mockSpace]),
      } as any);

      const result = await service.searchBookings({});

      expect(result.bookings).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(20);
      expect(result.totalPages).toBe(1);
    });

    it('should search bookings with custom filters', async () => {
      const bookings = [mockBooking];
      MockedBooking.find.mockReturnValue({
        sort: jest.fn().mockReturnValue({
          skip: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              lean: jest.fn().mockResolvedValue(bookings),
            }),
          }),
        }),
      } as any);
      MockedBooking.countDocuments.mockResolvedValue(1);
      MockedSpace.find.mockReturnValue({
        lean: jest.fn().mockResolvedValue([mockSpace]),
      } as any);

      const result = await service.searchBookings({
        spaceId: mockSpace._id.toString(),
        userId: mockBooking.userId.toString(),
        status: BookingStatus.PENDING,
        page: 2,
        limit: 10,
      });

      expect(result.page).toBe(2);
      expect(result.limit).toBe(10);
    });
  });

  describe('checkAvailability', () => {
    it('should check availability for a time slot', async () => {
      const availabilityResult = {
        isAvailable: true,
        conflicts: [],
        spaceInfo: {
          id: mockSpace._id.toString(),
          name: mockSpace.name,
          type: mockSpace.type,
          capacity: mockSpace.capacity,
        },
      };

      MockedAvailabilityService.checkTimeSlotAvailability.mockResolvedValue(availabilityResult);

      const result = await service.checkAvailability(
        mockSpace._id.toString(),
        mockBooking.startTime,
        mockBooking.endTime,
      );

      expect(result).toBe(availabilityResult);
      expect(MockedAvailabilityService.checkTimeSlotAvailability).toHaveBeenCalledWith(
        mockSpace._id.toString(),
        mockBooking.startTime,
        mockBooking.endTime,
        undefined,
      );
    });
  });

  describe('findAvailableSlots', () => {
    it('should find available slots', async () => {
      const slots = [
        {
          isAvailable: true,
          conflicts: [],
          availableSlots: [
            {
              startTime: mockBooking.startTime,
              endTime: mockBooking.endTime,
              duration: 3,
              isRecommended: true,
            },
          ],
          spaceInfo: {
            id: mockSpace._id.toString(),
            name: mockSpace.name,
            type: mockSpace.type,
            capacity: mockSpace.capacity,
          },
        },
      ];

      MockedAvailabilityService.findAvailableSlots.mockResolvedValue(slots);

      const result = await service.findAvailableSlots({
        startDate: mockBooking.startTime,
        endDate: mockBooking.endTime,
        duration: 3,
      });

      expect(result).toBe(slots);
      expect(MockedAvailabilityService.findAvailableSlots).toHaveBeenCalledWith({
        startDate: mockBooking.startTime,
        endDate: mockBooking.endTime,
        duration: 3,
      });
    });
  });

  describe('getBookingStats', () => {
    it('should get booking statistics', async () => {
      const stats = {
        totalBookings: 10,
        totalHours: 30,
        utilizationRate: 25.5,
        averageBookingDuration: 3.0,
      };

      MockedAvailabilityService.getAvailabilityStats.mockResolvedValue(stats);

      const result = await service.getBookingStats(mockSpace._id.toString(), 30);

      expect(result).toBe(stats);
      expect(MockedAvailabilityService.getAvailabilityStats).toHaveBeenCalledWith(
        mockSpace._id.toString(),
        30,
      );
    });
  });

  describe('validateBookingParams', () => {
    it('should validate booking parameters', async () => {
      const validationResult = {
        isValid: true,
        errors: [],
      };

      MockedBookingValidator.validateBooking.mockResolvedValue(validationResult);

      const result = await service.validateBookingParams({
        spaceId: mockSpace._id.toString(),
        userId: mockBooking.userId.toString(),
        startTime: mockBooking.startTime,
        endTime: mockBooking.endTime,
        contactInfo: mockBooking.contactInfo,
      });

      expect(result).toBe(validationResult);
    });
  });

  describe('getLockStatus', () => {
    it('should get lock status', async () => {
      MockedBookingLockService.isLocked.mockResolvedValue(mockLockInfo);

      const result = await service.getLockStatus({
        spaceId: mockSpace._id.toString(),
        startTime: mockBooking.startTime,
        endTime: mockBooking.endTime,
      });

      expect(result).toBe(mockLockInfo);
    });
  });

  describe('cleanupExpiredLocks', () => {
    it('should cleanup expired locks', async () => {
      MockedBookingLockService.cleanupExpiredLocks.mockResolvedValue(5);

      const result = await service.cleanupExpiredLocks();

      expect(result).toBe(5);
    });
  });

  describe('getServiceStats', () => {
    it('should get service statistics', async () => {
      const lockStats = { totalLocks: 10, activeLocks: 5 };
      const validatorCacheStats = { size: 20, keys: ['key1', 'key2'] };
      const availabilityCacheStats = { size: 15, keys: ['key3', 'key4'] };

      MockedBookingLockService.getLockStats.mockResolvedValue(lockStats);
      MockedBookingValidator.getCacheStats.mockReturnValue(validatorCacheStats);
      MockedAvailabilityService.getCacheStats.mockReturnValue(availabilityCacheStats);

      const result = await service.getServiceStats();

      expect(result).toEqual({
        lockStats,
        cacheStats: {
          validator: validatorCacheStats,
          availability: availabilityCacheStats,
        },
      });
    });
  });

  describe('calculateBookingCost', () => {
    it('should calculate booking cost correctly', async () => {
      MockedSpace.findById.mockResolvedValue(mockSpace);

      const result = await service['calculateBookingCost'](
        mockSpace._id.toString(),
        mockBooking.startTime,
        mockBooking.endTime,
      );

      // 3 hours * 100 hourly rate = 300
      expect(result).toBe(300);
    });

    it('should fail when space is not found for cost calculation', async () => {
      MockedSpace.findById.mockResolvedValue(null);

      await expect(
        service['calculateBookingCost'](
          'nonexistent-space-id',
          mockBooking.startTime,
          mockBooking.endTime,
        )
      ).rejects.toThrow('Space not found for cost calculation');
    });
  });
});