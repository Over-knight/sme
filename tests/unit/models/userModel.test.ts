/**
 * Unit test for User model
 */
import { afterEach, describe, expect, it } from '@jest/globals';
import { User } from '../../../src/models/userModel';
import { createTestUser } from '../../helpers/factories';
import { UserRole } from '../../../src/types/role';

describe('User Model', () => {
  afterEach(async () => {
    await User.deleteMany({});
  });

  it('should create a user with default values', async () => {
    // Use the type-safe factory function
    const user = await createTestUser();

    expect(user.email).toBeDefined();
    expect(user.isVerified).toBe(true); // Default in our factory
    expect(user.twoFactorEnabled).toBe(false);
    expect(user.role).toBe(UserRole.MEMBER);
    expect(user.createdAt).toBeDefined();
    expect(user.updatedAt).toBeDefined();
  });

  it('should create a user with custom values', async () => {
    const customEmail = 'custom@example.com';
    
    // Use the type-safe factory with custom options
    const user = await createTestUser({
      firstName: 'Custom',
      lastName: 'User',
      email: customEmail,
      role: UserRole.ADMIN,
      isVerified: false
    });

    expect(user.firstName).toBe('Custom');
    expect(user.lastName).toBe('User');
    expect(user.email).toBe(customEmail);
    expect(user.isVerified).toBe(false);
    expect(user.role).toBe(UserRole.ADMIN);
  });

  it('should not allow creating a user without an email', async () => {
    // Attempt to create a user directly without using the factory
    // to test validation errors
    const invalidUser = new User({
      firstName: 'Test',
      lastName: 'User',
      passwordHash: 'hashed_password',
    });

    // TypeScript validation should catch this at compile time,
    // but we also test runtime validation
    await expect(invalidUser.save()).rejects.toThrow();
  });

  it('should hash the password before saving', async () => {
    const plainPassword = 'TestPassword123!';
    
    // Create user with plain password
    const user = await createTestUser({
      password: plainPassword
    });

    // Password should be hashed and not equal to the plain password
    expect(user.passwordHash).not.toBe(plainPassword);
    // The passwordHash should be a string with significant length
    expect(typeof user.passwordHash).toBe('string');
    expect(user.passwordHash.length).toBeGreaterThan(20);
  });
});
