import type { Config } from '@jest/types';

const config: Config.InitialOptions = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  transform: {
    '^.+\\.(ts|tsx)$': 'ts-jest',
  },
  testMatch: ['**/tests/unit/**/*.test.ts'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  collectCoverage: true,
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.test.ts',
    '!src/**/__tests__/**',
  ],
  coverageDirectory: 'coverage/unit',
  setupFiles: ['./tests/setup/env.setup.ts'],
  setupFilesAfterEnv: ['./tests/setup/unit.setup.ts'],
  testTimeout: 10000, // Unit tests should be faster
  forceExit: true,
  detectOpenHandles: true,
};

export default config;