/** @type {import('@jest/types').Config.InitialOptions} */
const config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  transformIgnorePatterns: [
    'node_modules/(?!(redis|@redis|cluster-key-slot)/)',
  ],
  transform: {
    '^.+\.(ts|tsx)$': ['@swc/jest', {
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
  testMatch: ['<rootDir>/tests/unit/**/*.test.ts'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  collectCoverage: true,
  collectCoverageFrom: [
    '<rootDir>/src/**/*.ts',
    '!<rootDir>/src/**/*.test.ts',
    '!<rootDir>/src/**/__tests__/**',
  ],
  coverageDirectory: '<rootDir>/coverage/unit',
  setupFiles: ['<rootDir>/tests/setup/env.setup.ts'],
  setupFilesAfterEnv: ['<rootDir>/tests/setup/unit.setup.ts'],
  testTimeout: 10000, // Unit tests should be faster
  forceExit: true,
  detectOpenHandles: true,
};

module.exports = config;