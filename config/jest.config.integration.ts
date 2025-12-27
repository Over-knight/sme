import type { Config } from '@jest/types';

const config: Config.InitialOptions = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  transform: {
    '^.+\\.(ts|tsx)$': 'ts-jest',
  },
  testMatch: ['**/tests/integration/**/*.test.ts'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
  collectCoverage: true,
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.test.ts',
    '!src/**/__tests__/**',
  ],
  coverageDirectory: 'coverage/integration',
  setupFiles: ['./tests/setup/env.setup.ts'],
  setupFilesAfterEnv: ['./tests/setup/integration.setup.ts'],
  testTimeout: 15000, // Integration tests might need more time than unit tests
  forceExit: true,
  detectOpenHandles: true,
};

export default config;
