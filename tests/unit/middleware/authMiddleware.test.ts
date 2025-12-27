import request from 'supertest';
import express from 'express';
import { authMiddleware } from '../../../src/middlewares/authMiddleware';
import jwt from 'jsonwebtoken';
import { User } from '../../../src/models/userModel';
import dotenv from 'dotenv';

const app = express();
app.use(express.json());

app.get('/api/auth/me', authMiddleware(), (req, res) => {
  res.json((req as any).user);
});
dotenv.config();

const VALID_OBJECT_ID = '507f1f77bcf86cd799439011';
const TEST_USER_EMAIL = 'test@example.com';
const TEST_USER_PASSWORD_HASH =
  '$2a$10$testtesttesttesttesttesttesttesttesttesttesttesttesttesttestte';

describe('authMiddleware', () => {
  let token: string;
  let expiredToken: string;
  const JWT_SECRET = process.env.JWT_SECRET || 'default-secret';

  beforeAll(async () => {
    await User.deleteMany({});
    await User.create({
      _id: VALID_OBJECT_ID,
      name: 'Test User',
      email: TEST_USER_EMAIL,
      passwordHash: TEST_USER_PASSWORD_HASH,
      isVerified: true,
      twoFactorEnabled: false,
      twoFactorSecret: '',
    });

    const userPayload = { userId: VALID_OBJECT_ID, email: TEST_USER_EMAIL };
    token = jwt.sign(userPayload, JWT_SECRET, { expiresIn: '1h' });
    expiredToken = jwt.sign(userPayload, JWT_SECRET, { expiresIn: -1 });
  });

  afterAll(async () => {
    await User.deleteMany({});
  });

  it('attaches user to req with valid token in header', async () => {
    console.log('Test token payload:', jwt.decode(token));
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    console.log('Response body:', res.body);
    expect(res.status).not.toBe(401);
    expect(res.body.email).toBeDefined();
  });

  it('returns 401 for missing token when required', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/token/i);
  });

  it('returns 401 for invalid token', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer invalidtoken');
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/invalid/i);
  });

  it('returns 401 for expired token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(res.status).toBe(401);

    expect(res.body.message).toMatch(/expired|invalid/i);
  });
});
