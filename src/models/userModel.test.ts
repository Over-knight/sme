import { User } from './userModel';
import { afterEach, describe, it, expect } from '@jest/globals';

afterEach(async () => {
  await User.deleteMany({});
});

describe('User Model', () => {
  it('should create a user with default values', async () => {
    const user = await User.create({
      name: 'Test User',
      email: 'test@example.com',
      passwordHash: 'hashed_password',
    });

    expect(user.email).toBe('test@example.com');
    expect(user.isVerified).toBe(false);
    expect(user.twoFactorEnabled).toBe(false);
    expect(user.createdAt).toBeDefined();
    expect(user.updatedAt).toBeDefined();
  });

  it('should not allow creating a user without an email', async () => {
    await expect(
      User.create({
        name: 'Test User',
        passwordHash: 'hashed_password',
      }),
    ).rejects.toThrow();
  });

  it('should not allow duplicate emails', async () => {
    await User.create({
      name: 'Test User 1',
      email: 'test@example.com',
      passwordHash: 'hashed_password',
    });

    await expect(
      User.create({
        name: 'Test User 2',
        email: 'test@example.com',
        passwordHash: 'another_hash',
      }),
    ).rejects.toThrow();
  });
});
