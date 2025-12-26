import { BookingLockService, BookingLockParams } from '../../../src/services/bookingLockService';
import { getRedisClient } from '../../../src/config/redis';
import { createClient } from 'redis';

type RedisClientType = ReturnType<typeof createClient>;

// Mock Redis
jest.mock('../../../src/config/redis');

const MockedGetRedisClient = getRedisClient as jest.Mock;

describe('BookingLockService', () => {
  let service: BookingLockService;
  let mockRedis: jest.Mocked<RedisClientType>;

  beforeEach(() => {
    mockRedis = {
      set: jest.fn(),
      get: jest.fn(),
      del: jest.fn(),
      keys: jest.fn(),
      eval: jest.fn(),
      disconnect: jest.fn(),
    } as any;

    MockedGetRedisClient.mockReturnValue(mockRedis);
    service = new BookingLockService();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('acquireLock', () => {
    const lockParams: BookingLockParams = {
      spaceId: '507f1f77bcf86cd799439011',
      startTime: new Date('2024-01-01T10:00:00Z'),
      endTime: new Date('2024-01-01T12:00:00Z'),
      userId: '507f1f77bcf86cd799439012',
      lockDuration: 30000,
    };

    it('should successfully acquire a lock when no existing lock exists', async () => {
      mockRedis.set.mockResolvedValue('OK');

      const result = await service.acquireLock(lockParams);

      expect(result).not.toBeNull();
      expect(result!.lockId).toBeDefined();
      expect(result!.resourceId).toContain('booking_lock:');
      expect(result!.acquiredAt).toBeInstanceOf(Date);
      expect(result!.expiresAt).toBeInstanceOf(Date);
      expect(result!.ttl).toBe(30000);

      expect(mockRedis.set).toHaveBeenCalledWith(
        expect.stringContaining('booking_lock:'),
        expect.stringContaining('"lockId"'),
        {
          PX: 30000,
          NX: true,
        }
      );
    });

    it('should return null when lock already exists', async () => {
      mockRedis.set.mockResolvedValue(null);

      const result = await service.acquireLock(lockParams);

      expect(result).toBeNull();
    });

    it('should acquire expired lock', async () => {
      const expiredLockData = JSON.stringify({
        lockId: 'old-lock-id',
        spaceId: lockParams.spaceId,
        startTime: lockParams.startTime.toISOString(),
        endTime: lockParams.endTime.toISOString(),
        userId: lockParams.userId,
        acquiredAt: new Date(Date.now() - 60000).toISOString(),
        expiresAt: new Date(Date.now() - 30000).toISOString(), // Expired
      });

      mockRedis.set.mockResolvedValueOnce(null); // First attempt fails
      mockRedis.get.mockResolvedValue(expiredLockData);
      mockRedis.eval.mockResolvedValue('ACQUIRED_EXPIRED');

      const result = await service.acquireLock(lockParams);

      expect(result).not.toBeNull();
      expect(mockRedis.eval).toHaveBeenCalled();
    });

    it('should handle Redis errors gracefully', async () => {
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      mockRedis.set.mockRejectedValue(new Error('Redis connection failed'));

      await expect(service.acquireLock(lockParams)).rejects.toThrow(
        'Failed to acquire booking lock'
      );
      consoleErrorSpy.mockRestore();
    });
  });

  describe('releaseLock', () => {
    const lockInfo = {
      lockId: 'test-lock-id',
      resourceId: 'booking_lock:507f1f77bcf86cd799439011:2024-01-01T10:00:507f1f77bcf86cd799439011:1640995200000:1641002400000',
      acquiredAt: new Date(),
      expiresAt: new Date(Date.now() + 30000),
      ttl: 30000,
    };

    it('should successfully release a lock when lock ID matches', async () => {
      const lockData = JSON.stringify({
        lockId: 'test-lock-id',
        spaceId: '507f1f77bcf86cd799439011',
        startTime: '2024-01-01T10:00:00.000Z',
        endTime: '2024-01-01T12:00:00.000Z',
        userId: '507f1f77bcf86cd799439012',
        acquiredAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 30000).toISOString(),
      });

      mockRedis.get.mockResolvedValue(lockData);
      mockRedis.del.mockResolvedValue(1);

      const result = await service.releaseLock(lockInfo);

      expect(result).toBe(true);
      expect(mockRedis.del).toHaveBeenCalledWith(lockInfo.resourceId);
    });

    it('should return true when lock does not exist', async () => {
      mockRedis.get.mockResolvedValue(null);

      const result = await service.releaseLock(lockInfo);

      expect(result).toBe(true);
      expect(mockRedis.del).not.toHaveBeenCalled();
    });

    it('should return false when lock ID does not match', async () => {
      const lockData = JSON.stringify({
        lockId: 'different-lock-id',
        spaceId: '507f1f77bcf86cd799439011',
        startTime: '2024-01-01T10:00:00.000Z',
        endTime: '2024-01-01T12:00:00.000Z',
        userId: '507f1f77bcf86cd799439012',
        acquiredAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 30000).toISOString(),
      });

      mockRedis.get.mockResolvedValue(lockData);

      const result = await service.releaseLock(lockInfo);

      expect(result).toBe(false);
      expect(mockRedis.del).not.toHaveBeenCalled();
    });

    it('should handle Redis errors gracefully', async () => {
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      mockRedis.get.mockRejectedValue(new Error('Redis connection failed'));

      const result = await service.releaseLock(lockInfo);

      expect(result).toBe(false);
      consoleErrorSpy.mockRestore();
    });
  });

  describe('extendLock', () => {
    const lockInfo = {
      lockId: 'test-lock-id',
      resourceId: 'booking_lock:507f1f77bcf86cd799439011:2024-01-01T10:00:507f1f77bcf86cd799439011:1640995200000:1641002400000',
      acquiredAt: new Date(),
      expiresAt: new Date(Date.now() + 30000),
      ttl: 30000,
    };

    it('should successfully extend a lock when lock ID matches', async () => {
      const lockData = JSON.stringify({
        lockId: 'test-lock-id',
        spaceId: '507f1f77bcf86cd799439011',
        startTime: '2024-01-01T10:00:00.000Z',
        endTime: '2024-01-01T12:00:00.000Z',
        userId: '507f1f77bcf86cd799439012',
        acquiredAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 30000).toISOString(),
      });

      mockRedis.get.mockResolvedValue(lockData);
      mockRedis.set.mockResolvedValue('OK');

      const result = await service.extendLock(lockInfo, 60000);

      expect(result).toBe(true);
      expect(lockInfo.expiresAt.getTime()).toBeGreaterThan(Date.now() + 50000);
      expect(lockInfo.ttl).toBe(60000);
    });

    it('should return false when lock does not exist', async () => {
      mockRedis.get.mockResolvedValue(null);

      const result = await service.extendLock(lockInfo, 60000);

      expect(result).toBe(false);
    });

    it('should return false when lock ID does not match', async () => {
      const lockData = JSON.stringify({
        lockId: 'different-lock-id',
        spaceId: '507f1f77bcf86cd799439011',
        startTime: '2024-01-01T10:00:00.000Z',
        endTime: '2024-01-01T12:00:00.000Z',
        userId: '507f1f77bcf86cd799439012',
        acquiredAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 30000).toISOString(),
      });

      mockRedis.get.mockResolvedValue(lockData);

      const result = await service.extendLock(lockInfo, 60000);

      expect(result).toBe(false);
    });
  });

  describe('isLocked', () => {
    const lockParams: BookingLockParams = {
      spaceId: '507f1f77bcf86cd799439011',
      startTime: new Date('2024-01-01T10:00:00Z'),
      endTime: new Date('2024-01-01T12:00:00Z'),
    };

    it('should return lock info when lock exists and is not expired', async () => {
      const lockData = JSON.stringify({
        lockId: 'test-lock-id',
        spaceId: lockParams.spaceId,
        startTime: lockParams.startTime.toISOString(),
        endTime: lockParams.endTime.toISOString(),
        userId: '507f1f77bcf86cd799439012',
        acquiredAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 30000).toISOString(),
      });

      mockRedis.get.mockResolvedValue(lockData);

      const result = await service.isLocked(lockParams);

      expect(result).not.toBeNull();
      expect(result!.lockId).toBe('test-lock-id');
    });

    it('should return null when lock does not exist', async () => {
      mockRedis.get.mockResolvedValue(null);

      const result = await service.isLocked(lockParams);

      expect(result).toBeNull();
    });

    it('should return null when lock is expired', async () => {
      const expiredLockData = JSON.stringify({
        lockId: 'test-lock-id',
        spaceId: lockParams.spaceId,
        startTime: lockParams.startTime.toISOString(),
        endTime: lockParams.endTime.toISOString(),
        userId: '507f1f77bcf86cd799439012',
        acquiredAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() - 30000).toISOString(), // Expired
      });

      mockRedis.get.mockResolvedValue(expiredLockData);

      const result = await service.isLocked(lockParams);

      expect(result).toBeNull();
    });
  });

  describe('getActiveLocksForSpace', () => {
    it('should return active locks for a space', async () => {
      const spaceId = '507f1f77bcf86cd799439011';
      const lockKeys = [
        `booking_lock:${spaceId}:2024-01-01T10:00:1640995200000:1641002400000`,
        `booking_lock:${spaceId}:2024-01-01T14:00:1641009600000:1641016800000`,
      ];

      const lockData1 = JSON.stringify({
        lockId: 'lock-1',
        spaceId,
        startTime: '2024-01-01T10:00:00.000Z',
        endTime: '2024-01-01T12:00:00.000Z',
        userId: '507f1f77bcf86cd799439012',
        acquiredAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 30000).toISOString(),
      });

      const lockData2 = JSON.stringify({
        lockId: 'lock-2',
        spaceId,
        startTime: '2024-01-01T14:00:00.000Z',
        endTime: '2024-01-01T16:00:00.000Z',
        userId: '507f1f77bcf86cd799439012',
        acquiredAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 30000).toISOString(),
      });

      mockRedis.keys.mockResolvedValue(lockKeys);
      mockRedis.get
        .mockResolvedValueOnce(lockData1)
        .mockResolvedValueOnce(lockData2);

      const result = await service.getActiveLocksForSpace(spaceId);

      expect(result).toHaveLength(2);
      expect(result[0].lockId).toBe('lock-1');
      expect(result[1].lockId).toBe('lock-2');
    });

    it('should filter out expired locks', async () => {
      const spaceId = '507f1f77bcf86cd799439011';
      const lockKeys = [
        `booking_lock:${spaceId}:2024-01-01T10:00:1640995200000:1641002400000`,
      ];

      const expiredLockData = JSON.stringify({
        lockId: 'expired-lock',
        spaceId,
        startTime: '2024-01-01T10:00:00.000Z',
        endTime: '2024-01-01T12:00:00.000Z',
        userId: '507f1f77bcf86cd799439012',
        acquiredAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() - 30000).toISOString(), // Expired
      });

      mockRedis.keys.mockResolvedValue(lockKeys);
      mockRedis.get.mockResolvedValue(expiredLockData);

      const result = await service.getActiveLocksForSpace(spaceId);

      expect(result).toHaveLength(0);
    });
  });

  describe('cleanupExpiredLocks', () => {
    it('should clean up expired locks', async () => {
      const lockKeys = [
        'booking_lock:507f1f77bcf86cd799439011:2024-01-01T10:00:1640995200000:1641002400000',
        'booking_lock:507f1f77bcf86cd799439011:2024-01-01T14:00:1641009600000:1641016800000',
      ];

      const expiredLockData = JSON.stringify({
        lockId: 'expired-lock',
        spaceId: '507f1f77bcf86cd799439011',
        startTime: '2024-01-01T10:00:00.000Z',
        endTime: '2024-01-01T12:00:00.000Z',
        userId: '507f1f77bcf86cd799439012',
        acquiredAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() - 30000).toISOString(), // Expired
      });

      mockRedis.keys.mockResolvedValue(lockKeys);
      mockRedis.get.mockResolvedValue(expiredLockData);
      mockRedis.del.mockResolvedValue(1);

      const result = await service.cleanupExpiredLocks();

      expect(result).toBe(2);
      expect(mockRedis.del).toHaveBeenCalledTimes(2);
    });

    it('should handle Redis errors gracefully', async () => {
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      mockRedis.keys.mockRejectedValue(new Error('Redis connection failed'));

      const result = await service.cleanupExpiredLocks();

      expect(result).toBe(0);
      consoleErrorSpy.mockRestore();
    });
  });

  describe('getLockStats', () => {
    it('should return lock statistics', async () => {
      const lockKeys = [
        'booking_lock:507f1f77bcf86cd799439011:2024-01-01T10:00:1640995200000:1641002400000',
        'booking_lock:507f1f77bcf86cd799439011:2024-01-01T14:00:1641009600000:1641016800000',
        'booking_lock:507f1f77bcf86cd799439013:2024-01-01T16:00:1641016800000:1641024000000',
      ];

      const activeLockData = JSON.stringify({
        lockId: 'active-lock',
        spaceId: '507f1f77bcf86cd799439011',
        startTime: '2024-01-01T10:00:00.000Z',
        endTime: '2024-01-01T12:00:00.000Z',
        userId: '507f1f77bcf86cd799439012',
        acquiredAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 30000).toISOString(),
      });

      const expiredLockData = JSON.stringify({
        lockId: 'expired-lock',
        spaceId: '507f1f77bcf86cd799439011',
        startTime: '2024-01-01T14:00:00.000Z',
        endTime: '2024-01-01T16:00:00.000Z',
        userId: '507f1f77bcf86cd799439012',
        acquiredAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() - 30000).toISOString(), // Expired
      });

      mockRedis.keys.mockResolvedValue(lockKeys);
      mockRedis.get
        .mockResolvedValueOnce(activeLockData)
        .mockResolvedValueOnce(expiredLockData)
        .mockResolvedValueOnce(activeLockData);

      const result = await service.getLockStats();

      expect(result.totalLocks).toBe(3);
      expect(result.activeLocks).toBe(2);
      expect(result.expiredLocks).toBe(1);
      expect(result.locksBySpace['507f1f77bcf86cd799439011']).toBe(2);
      expect(result.locksBySpace['507f1f77bcf86cd799439013']).toBe(1);
    });

    it('should handle Redis errors gracefully', async () => {
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      mockRedis.keys.mockRejectedValue(new Error('Redis connection failed'));

      const result = await service.getLockStats();

      expect(result.totalLocks).toBe(0);
      expect(result.activeLocks).toBe(0);
      expect(result.expiredLocks).toBe(0);
      expect(result.locksBySpace).toEqual({});
      consoleErrorSpy.mockRestore();
    });
  });

  describe('Utility Methods', () => {
    it('should generate correct lock keys', () => {
      const spaceId = '507f1f77bcf86cd799439011';
      const startTime = new Date('2024-01-01T10:00:00Z');
      const endTime = new Date('2024-01-01T12:00:00Z');

      const lockKey = service['generateLockKey'](spaceId, startTime, endTime);

      expect(lockKey).toContain('booking_lock:');
      expect(lockKey).toContain(spaceId);
      expect(lockKey).toContain('2024-01-01T10:00'); // Time bucket
      expect(lockKey).toContain('1704103200000'); // Start time timestamp
      expect(lockKey).toContain('1704110400000'); // End time timestamp
    });

    it('should generate unique lock IDs', () => {
      const lockId1 = service['generateLockId']('user123');
      const lockId2 = service['generateLockId']('user123');

      expect(lockId1).not.toBe(lockId2);
      expect(lockId1).toContain('user123');
      expect(lockId2).toContain('user123');
    });

    it('should generate correct time buckets', () => {
      const date = new Date('2024-01-01T10:23:45Z');
      const bucket = service['getTimeBucket'](date);

      expect(bucket).toBe('2024-01-01T10:15'); // 15-minute bucket
    });
  });

  describe('close', () => {
    it('should close Redis connection', async () => {
      mockRedis.disconnect.mockResolvedValue(undefined);

      await service.close();

      expect(mockRedis.disconnect).toHaveBeenCalled();
    });
  });
});