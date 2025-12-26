import { BookingValidator, EventSpaceValidationStrategy, CoworkingSpaceValidationStrategy, BoardroomSpaceValidationStrategy } from '../../../src/validators/bookingValidator';
import { Booking } from '../../../src/models/bookingModel';
import { Space } from '../../../src/models/spaceModel';
import { BookingStatus, SpaceType } from '../../../src/types/spaceEnums';
import mongoose from 'mongoose';

// Mock the models
jest.mock('../../../src/models/bookingModel');
jest.mock('../../../src/models/spaceModel');

const MockedBooking = Booking as jest.Mocked<typeof Booking>;
const MockedSpace = Space as jest.Mocked<typeof Space>;

describe('BookingValidator', () => {
  let validator: BookingValidator;
  let mockSpace: any;
  let mockBooking: any;

  beforeEach(() => {
    validator = new BookingValidator();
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
      startTime: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000), // 15 days from now
      endTime: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000), // 3 hours later
      status: BookingStatus.PENDING,
      contactInfo: {
        name: 'John Doe',
        email: 'john@example.com',
        phone: '+1234567890',
      },
    };
  });

  describe('Basic Field Validation', () => {
    it('should validate a booking with all required fields', async () => {
      MockedSpace.findById.mockResolvedValue(mockSpace);
      MockedBooking.find.mockResolvedValue([]);

      const result = await validator.validateBooking(mockBooking);

      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should fail validation when spaceId is missing', async () => {
      const invalidBooking = { ...mockBooking, spaceId: undefined };

      const result = await validator.validateBooking(invalidBooking);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: 'MISSING_SPACE_ID',
          message: 'Space ID is required',
          field: 'spaceId',
        })
      );
    });

    it('should fail validation when startTime is missing', async () => {
      const invalidBooking = { ...mockBooking, startTime: undefined };

      const result = await validator.validateBooking(invalidBooking);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: 'MISSING_START_TIME',
          message: 'Start time is required',
          field: 'startTime',
        })
      );
    });

    it('should fail validation when endTime is missing', async () => {
      const invalidBooking = { ...mockBooking, endTime: undefined };

      const result = await validator.validateBooking(invalidBooking);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: 'MISSING_END_TIME',
          message: 'End time is required',
          field: 'endTime',
        })
      );
    });

    it('should fail validation when endTime is before startTime', async () => {
      const invalidBooking = {
        ...mockBooking,
        startTime: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
        endTime: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 1 day before start
      };

      const result = await validator.validateBooking(invalidBooking);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: 'INVALID_TIME_RANGE',
          message: 'End time must be after start time',
          field: 'endTime',
        })
      );
    });

    it('should fail validation when startTime is in the past', async () => {
      const invalidBooking = {
        ...mockBooking,
        startTime: new Date(Date.now() - 24 * 60 * 60 * 1000), // 1 day ago
        endTime: new Date(Date.now() - 23 * 60 * 60 * 1000),
      };

      const result = await validator.validateBooking(invalidBooking);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: 'PAST_START_TIME',
          message: 'Start time cannot be in the past',
          field: 'startTime',
        })
      );
    });

    it('should fail validation when contactInfo is missing', async () => {
      const invalidBooking = { ...mockBooking, contactInfo: undefined };

      const result = await validator.validateBooking(invalidBooking);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: 'MISSING_CONTACT_INFO',
          message: 'Contact information is required',
          field: 'contactInfo',
        })
      );
    });

    it('should fail validation when contact name is missing', async () => {
      const invalidBooking = {
        ...mockBooking,
        contactInfo: { ...mockBooking.contactInfo, name: undefined },
      };

      const result = await validator.validateBooking(invalidBooking);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: 'MISSING_CONTACT_NAME',
          message: 'Contact name is required',
          field: 'contactInfo.name',
        })
      );
    });
  });

  describe('Space Validation', () => {
    it('should fail validation when space is not found', async () => {
      MockedSpace.findById.mockResolvedValue(null);

      const result = await validator.validateBooking(mockBooking);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: 'SPACE_NOT_FOUND',
          message: 'Space not found',
          field: 'spaceId',
        })
      );
    });

    it('should fail validation when space is unavailable', async () => {
      const unavailableSpace = { ...mockSpace, status: 'unavailable' };
      MockedSpace.findById.mockResolvedValue(unavailableSpace);

      const result = await validator.validateBooking(mockBooking);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: 'SPACE_UNAVAILABLE',
          message: 'Space is currently unavailable',
          field: 'spaceId',
        })
      );
    });

    it('should fail validation for unsupported space type', async () => {
      const unsupportedSpace = { ...mockSpace, type: 'unsupported' };
      MockedSpace.findById.mockResolvedValue(unsupportedSpace);

      const result = await validator.validateBooking(mockBooking);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: 'UNSUPPORTED_SPACE_TYPE',
          message: expect.stringContaining('No validation strategy found for space type'),
          field: 'spaceId',
        })
      );
    });
  });

  describe('Event Space Validation', () => {
    beforeEach(() => {
      mockSpace.type = SpaceType.EVENT;
      MockedSpace.findById.mockResolvedValue(mockSpace);
    });

    it('should pass validation for event booking with 2+ weeks advance notice', async () => {
      MockedBooking.find.mockResolvedValue([]);

      const result = await validator.validateBooking(mockBooking);

      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should fail validation for event booking with less than 2 weeks advance notice', async () => {
      const shortNoticeBooking = {
        ...mockBooking,
        startTime: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000), // 10 days from now
        endTime: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000),
      };

      const result = await validator.validateBooking(shortNoticeBooking);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: 'INSUFFICIENT_ADVANCE_BOOKING',
          message: expect.stringContaining('2 weeks'),
          field: 'startTime',
        })
      );
    });

    it('should fail validation for event booking with less than 2 hours duration', async () => {
      const shortDurationBooking = {
        ...mockBooking,
        startTime: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
        endTime: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000 + 60 * 60 * 1000), // 1 hour
      };

      const result = await validator.validateBooking(shortDurationBooking);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: 'INSUFFICIENT_DURATION',
          message: expect.stringContaining('2 hours'),
          field: 'endTime',
        })
      );
    });

    it('should fail validation when buffer time conflicts with existing booking', async () => {
      const conflictingBooking = {
        _id: new mongoose.Types.ObjectId(),
        startTime: new Date(mockBooking.startTime.getTime() - 2 * 60 * 60 * 1000), // 2 hours before
        endTime: new Date(mockBooking.startTime.getTime() - 1 * 60 * 60 * 1000), // 1 hour before
        status: BookingStatus.CONFIRMED,
      };

      MockedBooking.find.mockResolvedValue([conflictingBooking]);

      const result = await validator.validateBooking(mockBooking);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: 'BUFFER_CONFLICT',
          message: expect.stringContaining('3-hour buffer'),
          field: 'startTime',
        })
      );
    });
  });

  describe('Coworking Space Validation', () => {
    beforeEach(() => {
      mockSpace.type = SpaceType.COWORKING;
      MockedSpace.findById.mockResolvedValue(mockSpace);
    });

    it('should pass validation for coworking booking with 1+ hour duration', async () => {
      const coworkingBooking = {
        ...mockBooking,
        startTime: new Date(Date.now() + 2 * 60 * 60 * 1000), // 2 hours from now
        endTime: new Date(Date.now() + 3 * 60 * 60 * 1000), // 3 hours from now
      };

      const result = await validator.validateBooking(coworkingBooking);

      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should fail validation for coworking booking with less than 1 hour duration', async () => {
      const shortDurationBooking = {
        ...mockBooking,
        startTime: new Date(Date.now() + 2 * 60 * 60 * 1000),
        endTime: new Date(Date.now() + 2 * 60 * 60 * 1000 + 30 * 60 * 1000), // 30 minutes
      };

      const result = await validator.validateBooking(shortDurationBooking);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: 'INSUFFICIENT_DURATION',
          message: expect.stringContaining('1 hour'),
          field: 'endTime',
        })
      );
    });

    it('should allow immediate booking for coworking spaces', async () => {
      const immediateBooking = {
        ...mockBooking,
        startTime: new Date(Date.now() + 30 * 60 * 1000), // 30 minutes from now
        endTime: new Date(Date.now() + 90 * 60 * 1000), // 1.5 hours from now
      };

      MockedBooking.find.mockResolvedValue([]);

      const result = await validator.validateBooking(immediateBooking);

      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });
  });

  describe('Boardroom Space Validation', () => {
    beforeEach(() => {
      mockSpace.type = SpaceType.BOARDROOM;
      MockedSpace.findById.mockResolvedValue(mockSpace);
    });

    it('should pass validation for boardroom booking with 24+ hours advance notice', async () => {
      const boardroomBooking = {
        ...mockBooking,
        startTime: new Date(Date.now() + 25 * 60 * 60 * 1000), // 25 hours from now
        endTime: new Date(Date.now() + 26 * 60 * 60 * 1000), // 26 hours from now
      };

      MockedBooking.find.mockResolvedValue([]);

      const result = await validator.validateBooking(boardroomBooking);

      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should fail validation for boardroom booking with less than 24 hours advance notice', async () => {
      const shortNoticeBooking = {
        ...mockBooking,
        startTime: new Date(Date.now() + 20 * 60 * 60 * 1000), // 20 hours from now
        endTime: new Date(Date.now() + 21 * 60 * 60 * 1000),
      };

      const result = await validator.validateBooking(shortNoticeBooking);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: 'INSUFFICIENT_ADVANCE_BOOKING',
          message: expect.stringContaining('24 hours'),
          field: 'startTime',
        })
      );
    });

    it('should fail validation when 1-hour buffer conflicts with existing booking', async () => {
      const conflictingBooking = {
        _id: new mongoose.Types.ObjectId(),
        startTime: new Date(mockBooking.startTime.getTime() - 30 * 60 * 1000), // 30 minutes before
        endTime: new Date(mockBooking.startTime.getTime() - 15 * 60 * 1000), // 15 minutes before
        status: BookingStatus.CONFIRMED,
      };

      MockedBooking.find.mockResolvedValue([conflictingBooking]);

      const result = await validator.validateBooking(mockBooking);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: 'BUFFER_CONFLICT',
          message: expect.stringContaining('1-hour buffer'),
          field: 'startTime',
        })
      );
    });
  });

  describe('Timezone Edge Cases', () => {
    beforeEach(() => {
      MockedSpace.findById.mockResolvedValue(mockSpace);
      MockedBooking.find.mockResolvedValue([]);
    });

    it('should fail validation for booking longer than 30 days', async () => {
      const startTime = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000);
      const longBooking = {
        ...mockBooking,
        startTime,
        endTime: new Date(startTime.getTime() + 31 * 24 * 60 * 60 * 1000), // 31 days later
      };

      const result = await validator.validateBooking(longBooking);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: 'BOOKING_TOO_LONG',
          message: 'Bookings cannot exceed 30 days',
          field: 'endTime',
        })
      );
    });
  });

  describe('Availability Check', () => {
    it('should return true when space is available', async () => {
      (Booking.checkAvailability as jest.Mock).mockResolvedValue(true);
      MockedBooking.find.mockReturnValue({
        select: jest.fn().mockResolvedValue([]),
      } as any);

      const result = await validator.checkAvailability(
        mockSpace._id.toString(),
        mockBooking.startTime,
        mockBooking.endTime,
      );

      expect(result.isAvailable).toBe(true);
      expect(result.conflicts).toBeUndefined();
    });

    it('should return false when space has conflicts', async () => {
      const conflictingBooking = {
        _id: new mongoose.Types.ObjectId(),
        startTime: mockBooking.startTime,
        endTime: mockBooking.endTime,
        status: BookingStatus.CONFIRMED,
        contactInfo: { name: 'Jane Doe', email: 'jane@example.com' },
      };

      (Booking.checkAvailability as jest.Mock).mockResolvedValue(false);
      MockedBooking.find.mockReturnValue({
        select: jest.fn().mockResolvedValue([conflictingBooking]),
      } as any);

      const result = await validator.checkAvailability(
        mockSpace._id.toString(),
        mockBooking.startTime,
        mockBooking.endTime,
      );

      expect(result.isAvailable).toBe(false);
      expect(result.conflicts).toHaveLength(1);
      expect(result.conflicts![0]).toMatchObject({
        _id: conflictingBooking._id,
        startTime: conflictingBooking.startTime,
        endTime: conflictingBooking.endTime,
        status: conflictingBooking.status,
        contactInfo: conflictingBooking.contactInfo,
      });
    });
  });

  describe('Cache Management', () => {
    it('should clear cache successfully', () => {
      expect(() => validator.clearCache()).not.toThrow();
    });

    it('should return cache statistics', () => {
      const stats = validator.getCacheStats();
      expect(stats).toHaveProperty('size');
      expect(stats).toHaveProperty('keys');
      expect(Array.isArray(stats.keys)).toBe(true);
    });
  });

  describe('Error Handling', () => {
    it('should handle database errors gracefully', async () => {
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      MockedSpace.findById.mockRejectedValue(new Error('Database connection failed'));

      const result = await validator.validateBooking(mockBooking);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: 'VALIDATION_ERROR',
          message: 'An unexpected error occurred during validation',
        })
      );
      consoleErrorSpy.mockRestore();
    });

    it('should handle buffer validation errors gracefully', async () => {
      MockedSpace.findById.mockResolvedValue(mockSpace);
      MockedBooking.find.mockRejectedValue(new Error('Database query failed'));

      const result = await validator.validateBooking(mockBooking);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: 'BUFFER_VALIDATION_ERROR',
          message: 'Error occurred while validating buffer time',
        })
      );
    });
  });
});

describe('EventSpaceValidationStrategy', () => {
  let strategy: EventSpaceValidationStrategy;
  let mockSpace: any;

  beforeEach(() => {
    strategy = new EventSpaceValidationStrategy();
    mockSpace = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Event Space',
      type: SpaceType.EVENT,
      capacity: 100,
    };
  });

  it('should return correct minimum advance booking hours', () => {
    expect(strategy.getMinimumAdvanceBookingHours()).toBe(14 * 24); // 2 weeks
  });

  it('should return correct minimum duration hours', () => {
    expect(strategy.getMinimumDurationHours()).toBe(2);
  });

  it('should return correct buffer hours', () => {
    expect(strategy.getBufferHours()).toBe(3);
  });
});

describe('CoworkingSpaceValidationStrategy', () => {
  let strategy: CoworkingSpaceValidationStrategy;

  beforeEach(() => {
    strategy = new CoworkingSpaceValidationStrategy();
  });

  it('should return correct minimum advance booking hours', () => {
    expect(strategy.getMinimumAdvanceBookingHours()).toBe(0);
  });

  it('should return correct minimum duration hours', () => {
    expect(strategy.getMinimumDurationHours()).toBe(1);
  });

  it('should return correct buffer hours', () => {
    expect(strategy.getBufferHours()).toBe(0);
  });
});

describe('BoardroomSpaceValidationStrategy', () => {
  let strategy: BoardroomSpaceValidationStrategy;

  beforeEach(() => {
    strategy = new BoardroomSpaceValidationStrategy();
  });

  it('should return correct minimum advance booking hours', () => {
    expect(strategy.getMinimumAdvanceBookingHours()).toBe(24);
  });

  it('should return correct minimum duration hours', () => {
    expect(strategy.getMinimumDurationHours()).toBe(1);
  });

  it('should return correct buffer hours', () => {
    expect(strategy.getBufferHours()).toBe(1);
  });
});