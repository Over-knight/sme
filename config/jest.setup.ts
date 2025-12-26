import { beforeAll, afterAll } from '@jest/globals';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { disconnectRedis } from '../src/config/redis';
import app from '../src/index'; // Import the Express app
import authRoutes from '../src/routes/authRoutes'; // Import authRoutes

// Global test setup
let mongod: MongoMemoryServer;

beforeAll(async () => {
  // Set up in-memory MongoDB for all tests
  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await mongoose.connect(uri);

  // Apply auth routes to the app instance for testing
  app.use('/api/v1/auth', authRoutes);
});

afterAll(async () => {
  // Clean up all connections
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }

  if (mongod) {
    await mongod.stop();
  }

  // Close Redis connections
  await disconnectRedis();

  // Force close any remaining connections
  await mongoose.disconnect();
});

// Handle unhandled promise rejections in tests
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// Handle uncaught exceptions in tests
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
});
