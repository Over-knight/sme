/**
 * Setup file for end-to-end tests
 * This file is loaded after the testing framework is installed
 */
import mongoose from 'mongoose';
import { app } from '../../src/index';
import supertest from 'supertest';

// Create a supertest agent for e2e testing
export const request = supertest(app);

// Setup database connection for e2e tests
beforeAll(async () => {
  // Connect to the test database
  await mongoose.connect(process.env.MONGODB_URI as string);

  // Increase Jest timeout for e2e tests
  jest.setTimeout(30000);
});

// We don't clear the database between e2e tests as they might depend on each other
// However, we should clear it before the whole suite runs
// This would be handled in a CI environment separately

// Close database connection after all tests
afterAll(async () => {
  await mongoose.disconnect();
});
