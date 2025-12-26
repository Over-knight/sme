# TypeScript Testing Guide

This guide explains how to use the new TypeScript-focused testing structure for the Space Management Backend.

## Test Categories

Our testing approach is split into three main categories:

1. **Unit Tests**: Fast tests that verify individual components in isolation
2. **Integration Tests**: Tests that verify multiple components working together
3. **End-to-End Tests**: Tests that simulate real user flows through the entire system

## Running Tests

```bash
# Run all tests (unit + integration)
npm test

# Run only unit tests
npm run test:unit

# Run only integration tests
npm run test:integration

# Run end-to-end tests
npm run test:e2e

# Run tests with coverage report
npm run test:coverage

# Run tests in watch mode (development)
npm run test:watch

# Run tests in CI mode
npm run test:ci
```

## Test Helpers and Utilities

We've created type-safe helpers to make testing easier and more consistent:

### Factory Functions

Factory functions in `tests/helpers/factories.ts` provide a convenient way to create test data:

```typescript
// Create a user with default values
const user = await createTestUser();

// Create a user with custom values
const adminUser = await createTestUser({
  name: 'Admin User',
  email: 'admin@example.com',
  role: Role.Admin,
  isVerified: true
});

// Create a space
const space = await createTestSpace({
  name: 'Meeting Room',
  capacity: 10
});

// Create a booking
const booking = await createTestBooking({
  user: user._id,
  space: space._id,
  startTime: new Date('2025-10-01T10:00:00Z')
});
```

### Test Utilities

Test utilities in `tests/helpers/test-utils.ts` provide type-safe testing functions:

```typescript
// Generate auth token for testing protected routes
const token = generateAuthToken(user);

// Create auth header for requests
const authHeader = getAuthHeader(token);

// Use in requests
const response = await request
  .get('/api/spaces')
  .set(authHeader);

// Type-safe response validation
if (isErrorResponse(response)) {
  console.log(response.body.error);
} else if (isSuccessResponse<Space[]>(response)) {
  const spaces = response.body.data;
  // spaces is now typed as Space[]
}
```

## Best Practices

1. **Always use factory functions** instead of direct model instantiation
2. **Add explicit types** to test variables and functions
3. **Use type guards** to validate API responses
4. **Separate test concerns** by test category (unit, integration, e2e)
5. **Clean up after tests** to prevent test interdependencies
