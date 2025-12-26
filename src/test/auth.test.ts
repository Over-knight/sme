import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../index';
import { User } from '../models/userModel';
import { beforeAll, afterAll, describe, it, expect } from '@jest/globals';
import dotenv from 'dotenv';

dotenv.config();

const TEST_USER_EMAIL = 'testuser@example.com';
const TEST_USER_PASSWORD = 'Password123';

describe('Auth Routes', () => {
  beforeAll(async () => {
    await User.deleteMany({});

    const passwordHash = await bcrypt.hash(TEST_USER_PASSWORD, 10);
    await User.create({
      name: 'Test User',
      email: TEST_USER_EMAIL,
      passwordHash,
      isVerified: true,
      twoFactorEnabled: false,
      twoFactorSecret: '',
    });
  });

  afterAll(async () => {
    await User.deleteMany({});
  });

  it('logs in successfully and sets refresh cookie', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.headers['set-cookie']).toBeDefined();
  });

  it('rejects login with wrong password', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_USER_EMAIL, password: 'WrongPassword' });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Invalid credentials');
  });

  it('allows access to /me with valid token', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD });

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.data.accessToken}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe(TEST_USER_EMAIL);
    expect(meRes.body.data.user).not.toHaveProperty('passwordHash');
  });

  it('rejects /me without token', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
  });
});
