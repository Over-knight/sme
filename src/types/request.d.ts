import { IUser } from '../models/userModel';

declare global {
  namespace Express {
    interface Request {
      user?: IUser;
    }
  }
}

declare module 'express-session' {
  interface SessionData {
    codeVerifier?: string;
    oauthState?: string;
  }
}
