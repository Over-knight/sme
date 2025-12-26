/**
 * Integration test for authentication API
 */
import { describe, expect, it, beforeEach } from '@jest/globals';
import supertest from 'supertest';
import app from '../../../src/index'; // Assuming your app is exported from index.ts
import { createTestUser } from '../../helpers/factories';
import { User } from '../../../src/models/userModel';

// Create supertest agent
const request = supertest(app);

describe('Authentication API', () => {
  beforeEach(async () => {
    // Clear users collection before each test
    await User.deleteMany({});
  });

  describe('POST /api/auth/login', () => {
    it('should login a user with valid credentials', async () => {
      // Create a test user with known credentials
      const testEmail = 'test@example.com';
      const testPassword = 'Password123!';
      
      await createTestUser({
        email: testEmail,
        password: testPassword,
        isVerified: true
      });

      // Attempt to login
      const response = await request
        .post('/api/v1/auth/login')
        .send({
          email: testEmail,
          password: testPassword
        });

      // Assert response
      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('data');
      expect(response.body.data).toHaveProperty('accessToken');
      expect(response.body.data).toHaveProperty('user');
      expect(response.body.data.user.email).toBe(testEmail);
    });

    it('should reject login with invalid credentials', async () => {
      // Create a test user
      const testEmail = 'test@example.com';
      await createTestUser({
        email: testEmail,
        password: 'correct-password'
      });

      // Attempt to login with wrong password
      const response = await request
        .post('/api/v1/auth/login')
        .send({
          email: testEmail,
          password: 'wrong-password'
        });

      // Assert response
      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('message');
    });
  });

  describe('POST /api/auth/register', () => {
    it('should register a new user', async () => {
      const newUser = {
        firstName: 'New',
        lastName: 'User',
        email: 'newuser@example.com',
        password: 'NewPassword123!'
      };

      // Register new user
      const response = await request
        .post('/api/v1/auth/register')
        .send(newUser);

      // Assert response
      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('message');
      expect(response.body).toHaveProperty('data');
      expect(response.body.data).toHaveProperty('user');
      expect(response.body.data.user.email).toBe(newUser.email);

      // Verify user was created in database
      const userInDb = await User.findOne({ email: newUser.email });
      expect(userInDb).toBeTruthy();
      expect(userInDb?.firstName).toBe(newUser.firstName);
      expect(userInDb?.lastName).toBe(newUser.lastName);
    });

    it('should not register user with existing email', async () => {
      // Create a user first
      const existingEmail = 'existing@example.com';
      await createTestUser({ email: existingEmail });

      // Try to register with the same email
      const response = await request
        .post('/api/v1/auth/register')
        .send({
          firstName: 'Another',
          lastName: 'User',
          email: existingEmail,
          password: 'Password123!'
        });

      // Assert response
      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('message');
    });
  });
});
