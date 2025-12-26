Postman guide — Testing Google OAuth with the backend

This document explains two practical ways to test the Google OAuth flow used by the app:

- Quick browser-based test (recommended)
- Advanced Postman-assisted test (manual PKCE + session cookie)

Notes about your backend implementation
- Initiation endpoint: GET /api/v1/auth/google
  - The server generates a PKCE code_verifier and code_challenge and stores the code_verifier and state in session.
  - Then it redirects the user to Google's authorization endpoint.
- Callback endpoint: GET /api/v1/auth/google/callback
  - Expects the same session (cookie) to exist so it can read the stored code_verifier and state.

Because the server uses server-side session storage for PKCE, the easiest reliable test is the browser flow. If you want to use Postman instead, you must replicate the session cookie that the server set when you first visited /api/v1/auth/google.

A. Quick browser flow (recommended)
1. Start your backend server locally:  
   ```bash
   npm run dev
   ```
2. Open a browser and visit:
   ```
   http://localhost:9000/api/v1/auth/google
   ```
3. The server will redirect you to Google's consent screen. Log in with a Google account and grant permissions.
4. Google will redirect back to your callback URL (configured in Google Cloud and `.env`):
   ```
   http://localhost:9000/api/v1/auth/google/callback?code=...&state=...
   ```
5. The backend will exchange the code and return JSON with the JWT token and user object (or redirect as configured). Check the response in the browser.

Why this works:
- The browser preserves the session cookie set by the server when you visited `/api/v1/auth/google`, so the server can access the stored `codeVerifier` and `state` during the callback.

B. Advanced Postman-assisted flow (if you really need Postman)
This flow is more manual because the server stores PKCE data in session. The steps below show how to reproduce the session cookie in Postman so the callback exchange will work.

1) Generate a PKCE pair (code_verifier + code_challenge)
- You can run the helper Node script (script available in repo) or use an online PKCE generator.

Node quick generator (if you have node):
```js
// Run with: node -r esm scripts/generate-pkce.mjs
import crypto from 'crypto';
const codeVerifier = crypto.randomBytes(32).toString('hex');
const challenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
console.log({ codeVerifier, challenge });
```

2) Open your browser and call the server's `/api/v1/auth/google` endpoint but with the PREPARED code_challenge and state stored in the server session.

Because the server code doesn't currently accept a client-supplied code_challenge, you'll need to capture the session cookie created by the server when you visit `/api/v1/auth/google`. The steps below describe capturing that cookie and re-using it in Postman.

Steps to capture and reuse session cookie (Chrome example):
- Open Chrome DevTools → Application → Cookies → find `http://localhost:9000`
- Visit `http://localhost:9000/api/v1/auth/google` in browser. The server will set a session cookie (for example `connect.sid`)
- Copy the cookie value from DevTools (name `connect.sid` or similar)

3) In Postman, construct the Google authorize URL using the server-generated code_challenge or the one you created. Example URL:
```
https://accounts.google.com/o/oauth2/v2/auth?response_type=code&client_id={{GOOGLE_CLIENT_ID}}&redirect_uri={{GOOGLE_REDIRECT_URI}}&scope=openid%20email%20profile&code_challenge={{code_challenge}}&code_challenge_method=S256&state={{state}}
```
- Paste that URL into your browser (not Postman) to complete authentication. After you sign in, Google will redirect to your callback URL with `code` and `state`.

4) Reuse session cookie in Postman and call the callback endpoint
- In Postman, create a GET request to your server's callback endpoint: `/api/v1/auth/google/callback?code=...&state=...`
- Add a header `Cookie: connect.sid=<value-from-browser>` (use the exact cookie name and value you observed).
- Send request. If the session cookie matches the server-side session that contains `codeVerifier`, the server should accept the callback and return a token.

Limitations and tips:
- If your server uses Redis for session storage, make sure Redis is reachable and the server's session TTL hasn't expired between the initial request and the callback reproduction.
- Using Postman for the full OAuth flow is cumbersome because browsers normally handle redirects and cookies automatically. Use the browser flow for reliability.

C. Test checklist (quick)
- [ ] Start server: `npm run dev`
- [ ] Ensure `.env` contains valid `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI`
- [ ] Use browser: visit `/api/v1/auth/google` and do sign-in
- [ ] Confirm callback returns JWT and user object

D. If callback returns errors
- Check server console for errors (token exchange, invalid state, missing codeVerifier)
- Common causes:
  - Session cookie not preserved between initiation and callback
  - Redirect URI mismatch between Google console and `.env`
  - Invalid client id/secret

E. Postman collection (manual) — quick reference for requests
- Request: Initiate (browser preferred)
  - GET http://localhost:9000/api/v1/auth/google
- Request: Callback (use Postman only if you copied session cookie)
  - GET http://localhost:9000/api/v1/auth/google/callback?code={{code}}&state={{state}}
  - Header: Cookie: connect.sid={{session_cookie_value}}

If you want, I can:
- Add a small helper script `scripts/generate-pkce.mjs` to repo
- Create a Postman collection JSON you can import (but will still require cookie handling for callback)


