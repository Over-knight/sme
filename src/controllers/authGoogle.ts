import { Request, Response } from 'express';
import type { CodeChallengeMethod } from 'google-auth-library';
import { OAuth2Client } from 'google-auth-library';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { User } from '../models/userModel.js';

const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI, JWT_SECRET } = process.env;

if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REDIRECT_URI) {
  throw new Error('Google OAuth environment variables are not configured');
}

// Initialize OAuth2Client with credentials
const oauth2Client = new OAuth2Client(
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  GOOGLE_REDIRECT_URI
);

function generatePKCE() {
  const codeVerifier = crypto.randomBytes(32).toString('hex');
  const challenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  return { codeVerifier, challenge };
}

export const googleAuth = (req: Request, res: Response): void => {
  try {
    const { challenge, codeVerifier } = generatePKCE();
    const state = crypto.randomBytes(16).toString('hex');

    // Initialize session if it doesn't exist and assign custom fields
    if (!req.session) {
      throw new Error('Session is not initialized');
    }
    req.session.codeVerifier = codeVerifier;
    req.session.oauthState = state;

    // Generate authentication URL using OAuth2Client
    const authUrl = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: ['openid', 'email', 'profile'],
      state: state,
      code_challenge: challenge,
      code_challenge_method: 'S256' as CodeChallengeMethod,
    });

    res.redirect(authUrl);
  } catch (error) {
    console.error('Google OAuth initiation error:', error);
    res.status(500).json({ error: 'Failed to initiate authentication' });
  }
};

export const googleCallback = async (req: Request, res: Response): Promise<void> => {
  const { code, state } = req.query as { code?: string; state?: string };
  const codeVerifier = req.session?.codeVerifier;
  const sessionState = req.session?.oauthState;

  // Check for missing code or code_verifier
  if (!code || !codeVerifier) {
    res.status(401).json({ error: 'Missing code or code_verifier' });
    return;
  }

  // Check for missing state
  if (!state) {
    res.status(401).json({ error: 'Missing state parameter' });
    return;
  }

  // Validate state parameter (CSRF protection)
  if (state !== sessionState) {
    res.status(400).json({ error: 'Invalid state parameter' });
    return;
  }

  try {
    // Exchange authorization code for tokens using OAuth2Client
    let tokenResponse;
    try {
      tokenResponse = await oauth2Client.getToken({
        code: code,
        codeVerifier: codeVerifier,
      });
      
      oauth2Client.setCredentials(tokenResponse.tokens);
    } catch (tokenError: any) {
      console.error('Token exchange error:', tokenError);

      if (tokenError.message?.includes('timeout') || tokenError.code === 'ETIMEDOUT') {
        res.status(504).json({ error: 'Request timeout - please try again' });
        return;
      }

      res.status(401).json({ error: 'Authentication failed - invalid credentials' });
      return;
    }

    // Get user info using OAuth2Client
    let userInfo;
    try {
      // Fetch user profile information
      const response = await oauth2Client.request({
        url: 'https://openidconnect.googleapis.com/v1/userinfo',
      });
      
      userInfo = response.data as any;
    } catch (userInfoError: any) {
      console.error('User info error:', userInfoError);

      if (userInfoError.message?.includes('timeout') || userInfoError.code === 'ETIMEDOUT') {
        res.status(504).json({ error: 'Request timeout - please try again' });
        return;
      }

      res.status(504).json({ error: 'Invalid user information from Google' });
      return;
    }

    const { sub, email, given_name, family_name } = userInfo;

    // Validate required user info
    if (!sub || !email) {
      res.status(504).json({ error: 'Invalid user information from Google' });
      return;
    }

    // Save/update user in database
    let user;
    try {
      user = await User.findOneAndUpdate(
        { oauthProvider: 'google', oauthId: sub },
        {
          email,
          firstName: given_name || 'Google',
          lastName: family_name || 'User',
          oauthProvider: 'google',
          oauthId: sub,
          isVerified: true, // Google users are pre-verified
          passwordHash: crypto.randomBytes(32).toString('hex'), // Random password for OAuth users
        },
        { upsert: true, new: true },
      );
    } catch (dbError: any) {
      console.error('Database error:', dbError);
      res.status(500).json({ error: 'Database error - please try again' });
      return;
    }

    // Generate JWT token
    let token;
    try {
      token = jwt.sign({ userId: user._id, email: user.email }, JWT_SECRET!, { expiresIn: '1h' });
    } catch (jwtError: any) {
      console.error('JWT error:', jwtError);
      res.status(500).json({ error: 'Token generation failed' });
      return;
    }

    // Clean up session
    if (req.session) {
      delete req.session.codeVerifier;
      delete req.session.oauthState;
    }

    // Return success response
    res.json({
      token,
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    });
  } catch (error: any) {
    console.error('Unexpected error in Google callback:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
