import type { Config } from '@jest/types';

const config: Config.InitialOptions = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  transform: {
    '^.+\\.(ts|tsx)$': ['@swc/jest', {
      jsc: {
        parser: {
          syntax: 'typescript',
          tsx: false,
          decorators: true,
        },
        target: 'es2020',
      },
    }],
  },
  rootDir: '../',
  testMatch: ['<rootDir>/tests/e2e/**/*.test.ts'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  collectCoverage: false, // E2E tests typically don't need coverage reports
  setupFiles: ['<rootDir>/tests/setup/env.setup.ts'],
  setupFilesAfterEnv: ['<rootDir>/tests/setup/e2e.setup.ts'],
  testTimeout: 30000, // E2E tests often need more time
  forceExit: true,
  detectOpenHandles: true,
};

export default config;
