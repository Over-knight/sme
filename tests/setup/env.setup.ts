/**
 * Environment setup for all tests
 * This file is loaded before the testing framework is installed
 */

import dotenv from 'dotenv';

// Load test environment variables
dotenv.config({ path: '.env.test' });

// Set test environment
process.env.NODE_ENV = 'test';

// Enable debug logging for integration tests to aid troubleshooting
process.env.DEBUG = process.env.DEBUG || 'true';

// Disable console.log during tests unless explicitly enabled
if (!process.env.DEBUG) {
  global.console.log = jest.fn();
}
