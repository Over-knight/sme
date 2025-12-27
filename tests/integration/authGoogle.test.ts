// tests/integration/authGoogle.test.ts
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../src/index';
import { User } from '../../src/models/userModel';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import { OAuth2Client } from 'google-auth-library';

// Mock google-auth-library BEFORE any imports that use it
jest.mock('google-auth-library');

// Create spies for User and JWT
const userFindOneAndUpdateSpy = jest.spyOn(User, 'findOneAndUpdate');
const jwtSignSpy = jest.spyOn(jwt, 'sign');

describe('Google OAuth 2.0 Flow', () => {
  let agent: ReturnType<typeof request.agent>;
  let stateFromSession: string;
  let mockGetToken: jest.Mock;
  let mockSetCredentials: jest.Mock;
  let mockRequest: jest.Mock;
  let mockGenerateAuthUrl: jest.Mock;

  beforeEach(async () => {
    agent = request.agent(app);
    
    // Setup mock functions
    mockGetToken = jest.fn();
    mockSetCredentials = jest.fn();
    mockRequest = jest.fn();
    mockGenerateAuthUrl = jest.fn().mockReturnValue('https://accounts.google.com/o/oauth2/v2/auth?test=param');

    // Mock the OAuth2Client constructor
    (OAuth2Client as jest.MockedClass<typeof OAuth2Client>).mockImplementation(() => ({
      getToken: mockGetToken,
      setCredentials: mockSetCredentials,
      request: mockRequest,
      generateAuthUrl: mockGenerateAuthUrl,
    } as any));
    
    // Clear all spies
    userFindOneAndUpdateSpy.mockClear();
    jwtSignSpy.mockClear();

    const res = await agent.get('/api/v1/auth/google');

    const redirectUrl = res.headers.location;
    const urlParams = new URLSearchParams(redirectUrl.split('?')[1]);
    stateFromSession = urlParams.get('state')!;

    // Set session data for tests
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
      expect(response.body.error).toBe('Missing state parameter');
    });

    describe('Error handling', () => {
      let consoleErrorSpy: ReturnType<typeof jest.spyOn>;

      beforeEach(() => {
        consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      });

      afterEach(() => {
        consoleErrorSpy.mockRestore();
      });

      it('should return 401 for token exchange failure', async () => {
        mockGetToken.mockRejectedValueOnce(new Error('Invalid grant'));

        const response = await agent.get(
          `/api/v1/auth/google/callback?code=bad_code&state=${stateFromSession}`,
        );
        expect(response.status).toBe(401);
        expect(response.body.error).toBe('Authentication failed - invalid credentials');
      });

      it('should return 504 for invalid user info', async () => {
        mockGetToken.mockResolvedValueOnce({
          tokens: {
            access_token: 'test_token',
          },
          res: null,
        });

        mockRequest.mockResolvedValueOnce({
          data: { name: 'Only Name' }, // Missing email and sub
        });

        const response = await agent.get(
          `/api/v1/auth/google/callback?code=invalid_user&state=${stateFromSession}`,
        );
        expect(response.status).toBe(504);
        expect(response.body.error).toBe('Invalid user information from Google');
      });

      it('should return 500 for DB error', async () => {
        mockGetToken.mockResolvedValueOnce({
          tokens: {
            access_token: 'token123',
            refresh_token: 'refresh123',
          },
          res: null,
        });

        mockRequest.mockResolvedValueOnce({
          data: {
            sub: 'sub123',
            email: 'db@test.com',
            given_name: 'DB',
            family_name: 'User',
          },
        });

        userFindOneAndUpdateSpy.mockRejectedValueOnce(new Error('DB Error'));

        const response = await agent.get(
          `/api/v1/auth/google/callback?code=db_error&state=${stateFromSession}`,
        );
        expect(response.status).toBe(500);
        expect(response.body.error).toBe('Database error - please try again');
      });

      it('should return 500 for JWT generation error', async () => {
        mockGetToken.mockResolvedValueOnce({
          tokens: {
            access_token: 'token123',
            refresh_token: 'refresh123',
          },
          res: null,
        });

        mockRequest.mockResolvedValueOnce({
          data: {
            sub: 'jwt123',
            email: 'jwt@test.com',
            given_name: 'JWT',
            family_name: 'User',
          },
        });

        userFindOneAndUpdateSpy.mockResolvedValueOnce({
          _id: 'jwt_user_id',
          email: 'jwt@test.com',
          firstName: 'JWT',
          lastName: 'User',
        } as any);

        (jwtSignSpy as jest.Mock).mockImplementationOnce(() => {
          throw new Error('JWT error');
        });

        const response = await agent.get(
          `/api/v1/auth/google/callback?code=jwt_fail&state=${stateFromSession}`,
        );
        expect(response.status).toBe(500);
        expect(response.body.error).toBe('Token generation failed');
      });
    });

    it('should return 200 and JWT for success', async () => {
      mockGetToken.mockResolvedValueOnce({
        tokens: {
          access_token: 'access_200',
          refresh_token: 'refresh_200',
        },
        res: null,
      });

      mockRequest.mockResolvedValueOnce({
        data: {
          sub: 'success_sub',
          email: 'success@test.com',
          given_name: 'Success',
          family_name: 'User',
        },
      });

      const mockUser = {
        _id: 'id123',
        email: 'success@test.com',
        firstName: 'Success',
        lastName: 'User',
      };

      userFindOneAndUpdateSpy.mockResolvedValueOnce(mockUser as any);
      (jwtSignSpy as jest.Mock).mockReturnValueOnce('jwt_200');
      
      const response = await agent.get(
        `/api/v1/auth/google/callback?code=success_code&state=${stateFromSession}`,
      );
      
      expect(response.status).toBe(200);
      expect(response.body.token).toBe('jwt_200');
      expect(response.body.user).toEqual({
        id: 'id123',
        email: 'success@test.com',
        firstName: 'Success',
        lastName: 'User',
      });
    });
  });

  afterAll(() => {
    userFindOneAndUpdateSpy.mockRestore();
    jwtSignSpy.mockRestore();
  });
});
