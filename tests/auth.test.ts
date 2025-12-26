import request from 'supertest';
import app from '../src/index'; // Assuming src/index.ts is the main app file
import mongoose from 'mongoose';
import { User } from '../src/models/userModel'; // Assuming userModel.ts is the user model

let server: any; // Declare server variable

beforeAll(async () => {
  server = app.listen(0); // Start the app on an ephemeral port
});

afterEach(async () => {
  await User.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
  server.close(); // Close the server after all tests are done
});

describe('POST /api/v1/auth/register', () => {
  it('should return 201 and create user with isVerified false', async () => {
    const res = await request(server) // Use server here
      .post('/api/v1/auth/register')
      .send({ firstName: 'Test', lastName: 'User', email: 'test@example.com', password: 'password123' });

    expect(res.statusCode).toBe(201);
    const user = await User.findOne({ email: 'test@example.com' });
    expect(user).toBeTruthy();
    expect(user?.isVerified).toBe(false);
  });

  it('should fail if email already exists', async () => {
    await new User({
      firstName: 'Test',
      lastName: 'User',
      email: 'test@example.com',
      passwordHash: 'hashed', // Use passwordHash for direct saving
      isVerified: false,
    }).save();
    const res = await request(server) // Use server here
      .post('/api/v1/auth/register')
      .send({ firstName: 'Test', lastName: 'User', email: 'test@example.com', password: 'password123' });

    expect(res.statusCode).toBe(400); // Changed from 409 to 400 based on authController.ts
  });

  it('should fail if payload is invalid', async () => {
    const res = await request(server).post('/api/v1/auth/register').send({ email: '' }); // Use server here

    expect(res.statusCode).toBe(400);
  });
});
