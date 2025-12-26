# Google OAuth Setup Guide

## Step 1: Create Google Cloud Project

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Click "Select a project" → "New Project"
3. Name it (e.g., "NitHub Space Management")
4. Click "Create"

## Step 2: Enable Google+ API

1. In the left sidebar, go to "APIs & Services" → "Library"
2. Search for "Google+ API"
3. Click on it and click "Enable"

## Step 3: Create OAuth 2.0 Credentials

1. Go to "APIs & Services" → "Credentials"
2. Click "Create Credentials" → "OAuth client ID"
3. If prompted, configure OAuth consent screen first:
   - User Type: External
   - App name: NitHub Space Management
   - User support email: your email
   - Developer contact: your email
   - Click "Save and Continue" through all steps

4. Back to Create OAuth client ID:
   - Application type: **Web application**
   - Name: NitHub Backend
   - Authorized redirect URIs:
     - `http://localhost:9000/api/v1/auth/google/callback` (for development)
     - `https://yourdomain.com/api/v1/auth/google/callback` (for production)
   - Click "Create"

5. Copy the **Client ID** and **Client Secret**

## Step 4: Update .env File

```
GOOGLE_CLIENT_ID=your_actual_client_id_here
GOOGLE_CLIENT_SECRET=your_actual_client_secret_here
GOOGLE_REDIRECT_URI=http://localhost:9000/api/v1/auth/google/callback
```

## Step 5: Test OAuth Flow

### Development:
1. Start your server: `npm run dev`
2. Visit: `http://localhost:9000/api/v1/auth/google`
3. You'll be redirected to Google login
4. After login, you'll be redirected back with a JWT token

### Production:
Update `GOOGLE_REDIRECT_URI` to your production URL

## Endpoints:

- **GET** `/api/v1/auth/google` - Initiates Google OAuth flow
- **GET** `/api/v1/auth/google/callback` - Handles Google callback

## Fixed Issues:

✅ Added missing environment variables
✅ Fixed User model field mapping (firstName/lastName instead of name)
✅ Added isVerified flag for Google users
✅ Added random passwordHash for OAuth users
✅ Proper error handling throughout the flow

## Security Features:

- PKCE (Proof Key for Code Exchange) for enhanced security
- State parameter for CSRF protection
- Proper session management
- Token expiration handling
