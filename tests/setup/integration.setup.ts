/**
 * Setup file for integration tests
 * This file is loaded after the testing framework is installed
 */
import mongoose from 'mongoose';
import { createClient } from 'redis';

type RedisClientType = ReturnType<typeof createClient>;

let redisClient: RedisClientType;

// Setup in-memory MongoDB (started by tests/setup/mongoMemory.setup.ts) and Redis for integration tests
beforeAll(async () => {
  // Wait for mongoose to be connected by the mongoMemory.setup.ts initializer.
  const timeout = 5000;
  const interval = 50;
  const start = Date.now();

  while (mongoose.connection.readyState !== 1) {
    if (Date.now() - start > timeout) {
      throw new Error('Timed out waiting for in-memory MongoDB to connect');
    }
    // small delay
    // eslint-disable-next-line no-await-in-loop
    await new Promise((r) => setTimeout(r, interval));
  }

  // Setup Redis mock - create client but don't connect for tests
  redisClient = createClient({
    url: 'redis://localhost:6379',
  });

  // Don't connect in tests - just create the client
  // Connection is mocked/stubbed in individual test files

  // Increase Jest timeout for integration tests
  jest.setTimeout(15000);
});

// Clean up database between tests
afterEach(async () => {
  // Only clear bookings and sessions between tests. Spaces are created once in
  // beforeAll for the integration suite and must be preserved across tests.
  try {
    await mongoose.connection.collection('bookings').deleteMany({});
  } catch (e) {
    // ignore if collection doesn't exist
  }

  try {
    await mongoose.connection.collection('guestbookingsessions').deleteMany({});
  } catch (e) {
    // ignore if collection doesn't exist
  }

  // Clear Redis cache (skip if not connected)
  try {
    if (redisClient.isOpen) {
      await redisClient.flushAll();
    }
  } catch (error) {
    // Ignore Redis errors in tests
  }
});

// Close connections after all tests
afterAll(async () => {
  // Close mongoose connection and stop the in-memory server if available
  try {
    await mongoose.disconnect();
  } catch (e) {
    // ignore
  }

  const mongoServer = (global as any).__MONGO_MEMORY_SERVER__;
  if (mongoServer) {
    try {
      await mongoServer.stop();
    } catch (e) {
      // ignore
    }
  }

  try {
    if (redisClient.isOpen) {
      await redisClient.disconnect();
    }
  } catch (error) {
    // Ignore Redis errors in tests
  }
});
