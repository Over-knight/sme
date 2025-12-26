// src/test/authGoogle.test.ts
import request from 'supertest';
import jwt from 'jsonwebtoken';
import axios from 'axios';
import app from '../index';
import { User } from '../models/userModel';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import dotenv from 'dotenv';

dotenv.config();

// Mock environment
process.env.GOOGLE_CLIENT_ID = 'test_client_id';
process.env.GOOGLE_CLIENT_SECRET = 'test_client_secret';
process.env.GOOGLE_REDIRECT_URI = 'http://localhost:3000/api/v1/auth/google/callback';
process.env.JWT_SECRET = 'test_jwt_secret';

// Use jest.spyOn instead of jest.mock for better control
const axiosPostSpy = jest.spyOn(axios, 'post');
const axiosGetSpy = jest.spyOn(axios, 'get');
const userFindOneAndUpdateSpy = jest.spyOn(User, 'findOneAndUpdate');
const jwtSignSpy = jest.spyOn(jwt, 'sign');

describe('Google OAuth 2.0 Flow', () => {
  let agent: ReturnType<typeof request.agent>;
  let stateFromSession: string;

  beforeEach(async () => {
    agent = request.agent(app);
    
    // Clear all spies
    axiosPostSpy.mockClear();
    axiosGetSpy.mockClear();
    userFindOneAndUpdateSpy.mockClear();
    jwtSignSpy.mockClear();

    const res = await agent.get('/api/v1/auth/google');

    const redirectUrl = res.headers.location;
    const urlParams = new URLSearchParams(redirectUrl.split('?')[1]);
    stateFromSession = urlParams.get('state')!;

    await agent.get('/__test/set-session?key=codeVerifier&value=test_verifier');
    await agent.get(`/__test/set-session?key=oauthState&value=${stateFromSession}`);
  });

  describe('OAuth Callback', () => {
    it('should return 401 for missing code', async () => {
      const response = await agent.get(`/api/v1/auth/google/callback?state=${stateFromSession}`);
      expect(response.status).toBe(401);
      expect(response.body.error).toBe('Missing code or code_verifier');
    });

    it('should return 401 for missing state', async () => {
      const response = await agent.get(`/api/v1/auth/google/callback?code=some_code`);
      expect(response.status).toBe(401);
      expect(response.body.error).toBe('Missing code or code_verifier');
    });

    describe('Error handling', () => {
      // Use the return type of jest.spyOn to avoid relying on jest.SpyInstance type
      let consoleErrorSpy: ReturnType<typeof jest.spyOn>;

      beforeEach(() => {
        consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      });

      afterEach(() => {
        consoleErrorSpy.mockRestore();
      });

      it('should return 401 for token exchange failure', async () => {
        axiosPostSpy.mockRejectedValueOnce({
          isAxiosError: true,
          response: { status: 401 },
          code: 'ERR_BAD_REQUEST',
        });

        const response = await agent.get(
          `/api/v1/auth/google/callback?code=bad_code&code_verifier=test_verifier&state=${stateFromSession}`,
        );
        expect(response.status).toBe(401);
        expect(response.body.error).toBe('Authentication failed - invalid credentials');
      });

      it('should return 401 for missing access token', async () => {
        axiosPostSpy.mockResolvedValueOnce({
          data: { refresh_token: 'only_refresh' },
        });

        const response = await agent.get(
          `/api/v1/auth/google/callback?code=missing_token&code_verifier=test_verifier&state=${stateFromSession}`,
        );
        expect(response.status).toBe(401);
        expect(response.body.error).toBe('Failed to obtain access token');
      });

      it('should return 504 for invalid user info', async () => {
        axiosPostSpy.mockResolvedValueOnce({
          data: { access_token: 'test_token' },
        });

        axiosGetSpy.mockResolvedValueOnce({
          data: { name: 'Only Name' }, // Missing email and sub
        });

        const response = await agent.get(
          `/api/v1/auth/google/callback?code=invalid_user&code_verifier=test_verifier&state=${stateFromSession}`,
        );
        expect(response.status).toBe(504);
        expect(response.body.error).toBe('Invalid user information from Google');
      });

      it('should return 500 for DB error', async () => {
        axiosPostSpy.mockResolvedValueOnce({
          data: { access_token: 'token123', refresh_token: 'refresh123' },
        });

        axiosGetSpy.mockResolvedValueOnce({
          data: {
            sub: 'sub123',
            email: 'db@test.com',
            name: 'DB User',
            picture: 'https://img.jpg',
          },
        });

        userFindOneAndUpdateSpy.mockRejectedValueOnce(new Error('DB Error'));

        const response = await agent.get(
          `/api/v1/auth/google/callback?code=db_error&code_verifier=test_verifier&state=${stateFromSession}`,
        );
        expect(response.status).toBe(500);
        expect(response.body.error).toBe('Database error - please try again');
      });

      it('should return 500 for JWT generation error', async () => {
        axiosPostSpy.mockResolvedValueOnce({
          data: { access_token: 'token123', refresh_token: 'refresh123' },
        });

        axiosGetSpy.mockResolvedValueOnce({
          data: {
            sub: 'jwt123',
            email: 'jwt@test.com',
            name: 'JWT User',
            picture: 'https://img.jpg',
          },
        });

        userFindOneAndUpdateSpy.mockResolvedValueOnce({
          _id: 'jwt_user_id',
          email: 'jwt@test.com',
          name: 'JWT User',
          picture: 'https://img.jpg',
        });

        (jwtSignSpy as jest.Mock).mockImplementationOnce(() => {
          throw new Error('JWT error');
        });

        const response = await agent.get(
          `/api/v1/auth/google/callback?code=jwt_fail&code_verifier=test_verifier&state=${stateFromSession}`,
        );
        expect(response.status).toBe(500);
        expect(response.body.error).toBe('Token generation failed');
      });
    });

    it('should return 200 and JWT for success', async () => {
      axiosPostSpy.mockResolvedValueOnce({
        data: { access_token: 'access_200', refresh_token: 'refresh_200' },
      });

      axiosGetSpy.mockResolvedValueOnce({
        data: {
          sub: 'success_sub',
          email: 'success@test.com',
          name: 'Success User',
          picture: 'https://pic.jpg',
        },
      });

      const mockUser = {
        _id: 'id123',
        email: 'success@test.com',
        name: 'Success User',
        picture: 'https://pic.jpg',
      };

      userFindOneAndUpdateSpy.mockResolvedValueOnce(mockUser as any);
      (jwtSignSpy as jest.Mock).mockReturnValueOnce('jwt_200');
      const response = await agent.get(
        `/api/v1/auth/google/callback?code=success_code&code_verifier=test_verifier&state=${stateFromSession}`,
      );
      expect(response.status).toBe(200);
      expect(response.body.token).toBe('jwt_200');
    });
  });

  afterAll(() => {
    // Restore all spies
    axiosPostSpy.mockRestore();
    axiosGetSpy.mockRestore();
    userFindOneAndUpdateSpy.mockRestore();
    jwtSignSpy.mockRestore();
  });
});
