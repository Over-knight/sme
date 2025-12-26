declare module 'cors';
declare module 'cookie-parser';

import { Session } from "express-session";

declare module 'express-session' {
  interface SessionData {
    codeVerifier?: string;
    oauthState?: string;
  }
}

declare namespace Express {
  interface Request {
    session: Session;
  }
}
