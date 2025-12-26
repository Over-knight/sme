import { AvailabilityService } from '../../../src/services/availabilityService';
import { Booking } from '../../../src/models/bookingModel';
import { Space } from '../../../src/models/spaceModel';
import { BookingStatus, SpaceType } from '../../../src/types/spaceEnums';
import { bookingValidator } from '../../../src/validators/bookingValidator';
import mongoose from 'mongoose';

// Mock the dependencies
jest.mock('../../../src/models/bookingModel');
jest.mock('../../../src/models/spaceModel');
jest.mock('../../../src/validators/bookingValidator');

const MockedBooking = Booking as jest.Mocked<typeof Booking>;
const MockedSpace = Space as jest.Mocked<typeof Space>;
const MockedBookingValidator = bookingValidator as jest.Mocked<typeof bookingValidator>;

describe('AvailabilityService', () => {
  let service: AvailabilityService;
  let mockSpace: any;
  let mockBooking: any;

  beforeEach(() => {
    service = new AvailabilityService();
    jest.clearAllMocks();

    mockSpace = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Test Space',
      type: SpaceType.EVENT,
      capacity: 50,
      status: 'available',
    };

    mockBooking = {
      _id: new mongoose.Types.ObjectId(),
      spaceId: mockSpace._id,
      startTime: new Date(Date.now() + 24 * 60 * 60 * 1000), // 1 day from now
      endTime: new Date(Date.now() + 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000), // 2 hours later
      status: BookingStatus.CONFIRMED,
      contactInfo: {
        name: 'John Doe',
        email: 'john@example.com',
      },
    };

    
    (MockedBooking.find as jest.Mock).mockReturnValue({
      select: jest.fn().mockReturnThis(),
      sort: jest.fn().mockResolvedValue([mockBooking]),
    });
    (MockedSpace.find as jest.Mock).mockReturnValue({
      sort: jest.fn().mockResolvedValue([]),
    });
    (bookingValidator.checkAvailability as jest.Mock).mockResolvedValue({
      isAvailable: true,
      conflicts: [],
    });
  });

  describe('checkTimeSlotAvailability', () => {
    it('should return available when no conflicts exist', async () => {
      jest.spyOn(service as any, 'getDetailedConflicts').mockResolvedValueOnce([]);
      (MockedSpace.findById as jest.Mock).mockResolvedValue(mockSpace);
      const result = await service.checkTimeSlotAvailability(
        mockSpace._id.toString(),
        mockBooking.startTime,
        mockBooking.endTime,
      );

      expect(result.isAvailable).toBe(true);
      expect(result.conflicts).toHaveLength(0);
      expect(result.spaceInfo).toEqual({
        id: mockSpace._id.toString(),
        name: mockSpace.name,
        type: mockSpace.type,
        capacity: mockSpace.capacity,
      });
    });

    it('should return unavailable when conflicts exist', async () => {
      (bookingValidator.checkAvailability as jest.Mock).mockResolvedValueOnce({
        isAvailable: false,
        conflicts: [mockBooking],
      });
      const result = await service.checkTimeSlotAvailability(
        mockSpace._id.toString(),
        mockBooking.startTime,
        mockBooking.endTime,
      );

      expect(result.isAvailable).toBe(false);
      expect(result.conflicts).toHaveLength(1);
      expect(result.conflicts![0]).toMatchObject({
        bookingId: mockBooking._id.toString(),
        startTime: mockBooking.startTime,
        endTime: mockBooking.endTime,
        status: mockBooking.status,
        contactInfo: mockBooking.contactInfo,
      });
    });

    it('should throw error when space is not found', async () => {
      (MockedSpace.findById as jest.Mock).mockResolvedValueOnce(null);

      await expect(
        service.checkTimeSlotAvailability(
          'nonexistent-space-id',
          mockBooking.startTime,
          mockBooking.endTime,
        )
      ).rejects.toThrow('Space not found');
    });

    it('should use cache for repeated requests', async () => {
      (MockedSpace.findById as jest.Mock).mockResolvedValue(mockSpace);
      // First call
      await service.checkTimeSlotAvailability(
        mockSpace._id.toString(),
        mockBooking.startTime,
        mockBooking.endTime,
      );

      // Second call should use cache
      await service.checkTimeSlotAvailability(
        mockSpace._id.toString(),
        mockBooking.startTime,
        mockBooking.endTime,
      );

      // Space.findById should only be called once due to caching
      expect(MockedSpace.findById).toHaveBeenCalledTimes(1);
    });
  });

  describe('findAvailableSlots', () => {
    it('should find available slots for multiple spaces', async () => {
      const startDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const endDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
      const duration = 2;

      const spaces = [
        {
          _id: new mongoose.Types.ObjectId(),
          name: 'Space 1',
          type: SpaceType.EVENT,
          capacity: 50,
          status: 'available',
        },
        {
          _id: new mongoose.Types.ObjectId(),
          name: 'Space 2',
          type: SpaceType.EVENT,
          capacity: 50,
          status: 'available',
        },
      ];

      (MockedSpace.find as jest.Mock).mockReturnValueOnce({ sort: () => Promise.resolve(spaces) });
      (MockedBooking.find as jest.Mock).mockReturnValueOnce({ sort: () => Promise.resolve([]) });
      (MockedSpace.findById as jest.Mock).mockImplementation((id) => {
        return Promise.resolve(spaces.find(s => s._id.toString() === id));
      });

      const results = await service.findAvailableSlots({
        startDate,
        endDate,
        duration,
        spaceType: SpaceType.EVENT,
      });

      expect(results).toHaveLength(2);
      expect(results[0].spaceInfo.name).toBe('Space 1');
      expect(results[1].spaceInfo.name).toBe('Space 2');
      expect(results[0].isAvailable).toBe(true);
      expect(results[1].isAvailable).toBe(true);
    });

    it('should throw error when date range exceeds 90 days', async () => {
      const startDate = new Date();
      const endDate = new Date(Date.now() + 100 * 24 * 60 * 60 * 1000); // 100 days

      await expect(
        service.findAvailableSlots({
          startDate,
          endDate,
          duration: 2,
        })
      ).rejects.toThrow('Search range cannot exceed 90 days');
    });

    it('should filter spaces by capacity when specified', async () => {
      const startDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const endDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);

      await service.findAvailableSlots({
        startDate,
        endDate,
        duration: 2,
        capacity: 30,
      });

      expect(MockedSpace.find).toHaveBeenCalledWith(
        expect.objectContaining({
          capacity: { $gte: 30 },
        })
      );
    });
  });

  describe('calculateAvailableSlots', () => {
    it('should calculate available slots between existing bookings', async () => {
      const startDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const endDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
      const duration = 2;

      const existingBooking = {
        _id: new mongoose.Types.ObjectId(),
        startTime: new Date(startDate.getTime() + 10 * 60 * 60 * 1000), // 10:00
        endTime: new Date(startDate.getTime() + 12 * 60 * 60 * 1000), // 12:00
        status: BookingStatus.CONFIRMED,
      };

      (MockedSpace.findById as jest.Mock).mockResolvedValue(mockSpace);
      (MockedBooking.find as jest.Mock).mockReturnValueOnce({ sort: () => Promise.resolve([existingBooking]) });

      const result = await service['calculateSpaceAvailability'](
        mockSpace._id.toString(),
        startDate,
        endDate,
        duration,
      );

      expect(result.isAvailable).toBe(true);
      expect(result.availableSlots).toBeDefined();
      expect(result.availableSlots!.length).toBeGreaterThan(0);
    });

    it('should respect buffer requirements for event spaces', async () => {
      const startDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const endDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
      const duration = 2;

      const existingBooking = {
        _id: new mongoose.Types.ObjectId(),
        startTime: new Date(startDate.getTime() + 10 * 60 * 60 * 1000), // 10:00
        endTime: new Date(startDate.getTime() + 12 * 60 * 60 * 1000), // 12:00
        status: BookingStatus.CONFIRMED,
      };

      (MockedSpace.findById as jest.Mock).mockResolvedValue(mockSpace);
      (MockedBooking.find as jest.Mock).mockReturnValueOnce({ sort: () => Promise.resolve([existingBooking]) });

      const result = await service['calculateSpaceAvailability'](
        mockSpace._id.toString(),
        startDate,
        endDate,
        duration,
      );

      expect(result.isAvailable).toBe(true);
      expect(result.availableSlots).toBeDefined();
      
      // Check that no slots conflict with the existing booking + buffer
      const conflictingSlots = result.availableSlots!.filter(slot => {
        const slotStart = slot.startTime.getTime();
        const slotEnd = slot.endTime.getTime();
        const bookingStart = existingBooking.startTime.getTime();
        const bookingEnd = existingBooking.endTime.getTime();
        const bufferMs = 3 * 60 * 60 * 1000; // 3 hours buffer

        return (
          (slotStart < bookingEnd + bufferMs && slotEnd > bookingStart - bufferMs)
        );
      });

      expect(conflictingSlots).toHaveLength(0);
    });
  });

  describe('getDetailedConflicts', () => {
    it('should return detailed conflict information', async () => {
      const conflictingBooking = {
        _id: new mongoose.Types.ObjectId(),
        startTime: mockBooking.startTime,
        endTime: mockBooking.endTime,
        status: BookingStatus.CONFIRMED,
        contactInfo: {
          name: 'Jane Doe',
          email: 'jane@example.com',
        },
      };

      const mockQuery = {
        sort: jest.fn().mockResolvedValue([conflictingBooking]),
      };
      (MockedBooking.find as jest.Mock).mockReturnValueOnce({
        select: jest.fn().mockReturnValue(mockQuery),
      } as any);

      const conflicts = await service['getDetailedConflicts'](
        mockSpace._id.toString(),
        mockBooking.startTime,
        mockBooking.endTime,
      );

      expect(conflicts).toHaveLength(1);
      expect(conflicts[0]).toMatchObject({
        bookingId: conflictingBooking._id.toString(),
        startTime: conflictingBooking.startTime,
        endTime: conflictingBooking.endTime,
        status: conflictingBooking.status,
        contactInfo: conflictingBooking.contactInfo,
        conflictType: 'overlap',
      });
    });

    it('should determine correct conflict types', async () => {
      const startTime = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const endTime = new Date(Date.now() + 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000);

      const overlapBooking = {
        _id: new mongoose.Types.ObjectId(),
        startTime: new Date(startTime.getTime() + 30 * 60 * 1000), // 30 minutes into the slot
        endTime: new Date(endTime.getTime() - 30 * 60 * 1000), // 30 minutes before end
        status: BookingStatus.CONFIRMED,
        contactInfo: { name: 'Test User', email: 'test@example.com' },
      };

      const mockQuery = {
        sort: jest.fn().mockResolvedValue([overlapBooking]),
      };
      (MockedBooking.find as jest.Mock).mockReturnValueOnce({
        select: jest.fn().mockReturnValue(mockQuery),
      } as any);

      const conflicts = await service['getDetailedConflicts'](
        mockSpace._id.toString(),
        startTime,
        endTime,
      );

      expect(conflicts[0].conflictType).toBe('overlap');
    });
  });

  describe('getAvailabilityStats', () => {
    it('should return correct availability statistics', async () => {
      const bookings = [
        {
          _id: new mongoose.Types.ObjectId(),
          startTime: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000), // 20 days ago
          endTime: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000), // 2 hours later
          status: BookingStatus.CONFIRMED,
        },
        {
          _id: new mongoose.Types.ObjectId(),
          startTime: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000), // 10 days ago
          endTime: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000), // 3 hours later
          status: BookingStatus.COMPLETED,
        },
      ];

      (MockedBooking.find as jest.Mock).mockReturnValue(Promise.resolve(bookings) as any);

      const stats = await service.getAvailabilityStats(mockSpace._id.toString(), 30);

      expect(stats.totalBookings).toBe(2);
      expect(stats.totalHours).toBe(5); // 2 + 3 hours
      expect(stats.utilizationRate).toBeGreaterThan(0);
      expect(stats.averageBookingDuration).toBe(2.5); // 5 hours / 2 bookings
    });

    it('should handle empty booking history', async () => {
      (MockedBooking.find as jest.Mock).mockReturnValue(Promise.resolve([]) as any);

      const stats = await service.getAvailabilityStats(mockSpace._id.toString(), 30);

      expect(stats.totalBookings).toBe(0);
      expect(stats.totalHours).toBe(0);
      expect(stats.utilizationRate).toBe(0);
      expect(stats.averageBookingDuration).toBe(0);
    });
  });

  describe('Cache Management', () => {
    it('should clear cache successfully', () => {
      expect(() => service.clearCache()).not.toThrow();
    });

    it('should return cache statistics', () => {
      const stats = service.getCacheStats();
      expect(stats).toHaveProperty('size');
      expect(stats).toHaveProperty('keys');
      expect(Array.isArray(stats.keys)).toBe(true);
    });
  });

  describe('Error Handling', () => {
    it('should handle database errors in checkTimeSlotAvailability', async () => {
      (MockedSpace.findById as jest.Mock).mockRejectedValueOnce(new Error('Database connection failed'));

      await expect(
        service.checkTimeSlotAvailability(
          mockSpace._id.toString(),
          mockBooking.startTime,
          mockBooking.endTime,
        )
      ).rejects.toThrow('Availability check failed');
    });

    it('should handle database errors in findAvailableSlots', async () => {
      (MockedSpace.find as jest.Mock).mockImplementationOnce(() => {
        throw new Error('Database query failed');
      });

      const startDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const endDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);

      await expect(
        service.findAvailableSlots({
          startDate,
          endDate,
          duration: 2,
        })
      ).rejects.toThrow('Slot search failed');
    });
  });

  describe('Utility Methods', () => {
    it('should correctly determine if times overlap', () => {
      const start1 = new Date('2024-01-01T10:00:00Z');
      const end1 = new Date('2024-01-01T12:00:00Z');
      const start2 = new Date('2024-01-01T11:00:00Z');
      const end2 = new Date('2024-01-01T13:00:00Z');

      const result = service['timesOverlap'](start1, end1, start2, end2);
      expect(result).toBe(true);
    });

    it('should correctly determine if times do not overlap', () => {
      const start1 = new Date('2024-01-01T10:00:00Z');
      const end1 = new Date('2024-01-01T12:00:00Z');
      const start2 = new Date('2024-01-01T13:00:00Z');
      const end2 = new Date('2024-01-01T15:00:00Z');

      const result = service['timesOverlap'](start1, end1, start2, end2);
      expect(result).toBe(false);
    });

    it('should return correct buffer hours for different space types', () => {
      expect(service['getBufferHoursForSpaceType'](SpaceType.EVENT)).toBe(3);
      expect(service['getBufferHoursForSpaceType'](SpaceType.BOARDROOM)).toBe(1);
      expect(service['getBufferHoursForSpaceType'](SpaceType.COWORKING)).toBe(0);
    });

    it('should correctly identify recommended time slots', () => {
      const businessHour = new Date('2024-01-01T10:00:00Z'); // 10 AM
      const eveningHour = new Date('2024-01-01T20:00:00Z'); // 8 PM

      expect(service['isRecommendedTimeSlot'](businessHour, SpaceType.EVENT)).toBe(true);
      expect(service['isRecommendedTimeSlot'](eveningHour, SpaceType.EVENT)).toBe(false);
      expect(service['isRecommendedTimeSlot'](businessHour, SpaceType.COWORKING)).toBe(true);
      expect(service['isRecommendedTimeSlot'](eveningHour, SpaceType.COWORKING)).toBe(true);
    });
  });
});