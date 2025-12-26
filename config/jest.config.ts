import type { Config } from 'jest';

const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: '../',
  testMatch: ['<rootDir>/**/*.test.ts', '<rootDir>/**/*.spec.ts'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  collectCoverage: true,
  collectCoverageFrom: [
    '<rootDir>/src/**/*.ts',
    '!<rootDir>/src/**/*.test.ts',
    '!<rootDir>/src/**/__tests__/**',
  ],
  coverageDirectory: '<rootDir>/coverage',
  setupFiles: ['<rootDir>/config/jest.setup.env.ts'],
  setupFilesAfterEnv: ['<rootDir>/config/jest.setup.ts'],
  testTimeout: 30000,
  forceExit: true,
  detectOpenHandles: true,
};

export default config;