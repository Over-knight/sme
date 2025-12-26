import { jobQueueService } from '../../../src/services/jobQueueService';
import { guestBookingService } from '../../../src/services/guestBookingService';
import { GuestBookingSession } from '../../../src/models';
import { connectDB } from '../../../src/config/db';
import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';

jest.mock('node-cron', () => ({
  schedule: jest.fn(),
  getTasks: jest.fn(() => new Map()),
}));

// Mock the guestBookingService
jest.mock('../../../src/services/guestBookingService', () => ({
  guestBookingService: {
    cleanupExpiredSessions: jest.fn(),
  },
}));

const mockGuestBookingService = guestBookingService as jest.Mocked<typeof guestBookingService>;

describe('JobQueueService Unit Tests', () => {
  beforeAll(async () => {
    await connectDB();
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    await GuestBookingSession.deleteMany({});
  });

  afterAll(async () => {
    await GuestBookingSession.deleteMany({});
    await mongoose.connection.close();
  });

  describe('initializeJobs', () => {
    it('should initialize scheduled jobs', () => {
      const cronMock = require('node-cron');
      cronMock.schedule.mockReturnValue({});

      jobQueueService.initializeJobs();

      expect(cronMock.schedule).toHaveBeenCalledWith(
        '*/5 * * * *', // Every 5 minutes
        expect.any(Function),
        {
          name: 'cleanup-expired-sessions',
          runOnInit: false,
        }
      );
    });
  });

  describe('triggerCleanup', () => {
    it('should trigger manual cleanup successfully', async () => {
      const mockResult = { deletedCount: 5 };
      mockGuestBookingService.cleanupExpiredSessions.mockResolvedValue(mockResult);

      const result = await jobQueueService.triggerCleanup();

      expect(mockGuestBookingService.cleanupExpiredSessions).toHaveBeenCalled();
      expect(result).toEqual(mockResult);
    });

    it('should handle cleanup errors', async () => {
      const error = new Error('Cleanup failed');
      mockGuestBookingService.cleanupExpiredSessions.mockRejectedValue(error);

      await expect(jobQueueService.triggerCleanup()).rejects.toThrow('Cleanup failed');
    });
  });

  describe('getStatus', () => {
    it('should return job queue status', () => {
      const status = jobQueueService.getStatus();

      expect(status).toHaveProperty('cleanupJobRunning');
      expect(status).toHaveProperty('totalJobs');
      expect(typeof status.cleanupJobRunning).toBe('boolean');
      expect(typeof status.totalJobs).toBe('number');
      expect(status.totalJobs).toBe(1);
    });
  });

  describe('stopJobs', () => {
    it('should stop all scheduled jobs', () => {
      const mockTask = {
        stop: jest.fn(),
      };
      const cronMock = require('node-cron');
      cronMock.getTasks.mockReturnValue(new Map([
        ['cleanup-expired-sessions', mockTask],
      ]));

      jobQueueService.stopJobs();

      expect(cronMock.getTasks).toHaveBeenCalled();
      expect(mockTask.stop).toHaveBeenCalled();
    });
  });
});