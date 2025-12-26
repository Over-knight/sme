/** @type {import('@jest/types').Config.InitialOptions} */
const config = {
  testEnvironment: 'node',
  rootDir: '../',
  testMatch: ['<rootDir>/tests/integration/**/*.test.ts'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  moduleNameMapper: {
    '^(\.{1,2}/.*)\.js$': '$1',
  },
  extensionsToTreatAsEsm: ['.ts'],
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
  collectCoverage: true,
  coverageDirectory: '<rootDir>/coverage',
  coverageReporters: ['text', 'lcov', 'json'],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.d.ts',
    '!src/**/*.test.ts',
    '!src/**/*.spec.ts',
  ],
  // Ensure environment variables and in-memory DB are created before any modules are imported
  setupFiles: ['<rootDir>/tests/setup/env.setup.ts', '<rootDir>/tests/setup/mongoMemory.setup.ts'],
  // Use integration.setup for Jest lifecycle hooks (afterEnv) such as cleanup
  setupFilesAfterEnv: ['<rootDir>/tests/setup/integration.setup.ts'],
  testTimeout: 15000, // Integration tests might need more time than unit tests
  forceExit: true,
  detectOpenHandles: true,
};

module.exports = config;