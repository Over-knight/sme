import { createClient } from 'redis';

let redisClient: ReturnType<typeof createClient> | null = null;

export const connectRedis = async (): Promise<void> => {
  try {
    // In tests, provide a stubbed client to avoid requiring a real Redis server
    if (process.env.NODE_ENV === 'test') {
      if (!redisClient) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        redisClient = {
          set: async () => 'OK',
          get: async () => null,
          del: async () => 1,
          keys: async () => [] as string[],
          eval: async () => 'ACQUIRED',
          disconnect: async () => {},
          ping: async () => 'PONG',
        } as unknown as ReturnType<typeof createClient>;
      }
      return;
    }

    if (!redisClient) {
      let redisUrl: string;
      if (process.env.REDIS_URL) {
        redisUrl = process.env.REDIS_URL;
      } else if (
        process.env.REDIS_HOST &&
        process.env.REDIS_PORT &&
        process.env.REDIS_PASSWORD
      ) {
        const user = process.env.REDIS_USER || 'default';
        redisUrl = `redis://${user}:${process.env.REDIS_PASSWORD}@${process.env.REDIS_HOST}:${process.env.REDIS_PORT}`;
      } else if (process.env.REDIS_HOST && process.env.REDIS_PORT) {
        redisUrl = `redis://${process.env.REDIS_HOST}:${process.env.REDIS_PORT}`;
      } else {
        redisUrl = 'redis://localhost:6379';
      }

      const redisOptions: { url: string; socket?: { tls: true; rejectUnauthorized: boolean } } = {
        url: redisUrl,
      };

      if (redisUrl.startsWith('rediss://')) {
        redisOptions.socket = {
          tls: true,
          rejectUnauthorized: false,
        };
      }
      redisClient = createClient(redisOptions);

      redisClient.on('connect', () => {
        console.log('✅ Redis connected successfully');
      });

      redisClient.on('error', (err: Error) => {
        console.error('❌ Redis connection error:', err.message);
      });

      redisClient.on('end', () => {
        console.log('🔌 Redis connection closed');
      });

      await redisClient.connect();
    }
  } catch (error) {
    console.error('❌ Failed to connect to Redis:', error);
  }
};

export const checkRedisHealth = async (): Promise<{ status: string; message?: string }> => {
  try {
    if (!redisClient) {
      return { status: 'disconnected', message: 'Redis client not initialized' };
    }

    const ping = await redisClient.ping();
    if (ping === 'PONG') {
      return { status: 'connected' };
    } else {
      return { status: 'error', message: 'Redis ping failed' };
    }
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : 'Unknown error' };
  }
};

export const getRedisClient = (): ReturnType<typeof createClient> | null => {
  return redisClient;
};

export const disconnectRedis = async (): Promise<void> => {
  if (redisClient) {
    await redisClient.disconnect();
    redisClient = null;
  }
};
