// src/test/userModel.test.ts
import { User } from '../models/userModel';
import { UserRole } from '../types/role';

describe('User Model', () => {
  it('should allow valid roles', async () => {
    for (const role of Object.values(UserRole)) {
      const user = new User({
        email: `${role}@test.com`,
        name: role,
        passwordHash: 'hash',
        role,
      });
      await expect(user.validate()).resolves.toBeUndefined();
    }
  });

  it('should reject invalid roles', async () => {
    const user = new User({
      email: 'badrole@test.com',
      name: 'Bad Role',
      passwordHash: 'hash',
      role: 'invalid_role',
    });
    await expect(user.validate()).rejects.toThrow();
  });
});
