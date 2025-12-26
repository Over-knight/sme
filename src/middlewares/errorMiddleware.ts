import express, { Request, Response } from 'express';
import { sendError } from '../utils/response';
import { UserServiceError } from '../services/userService';

export const notFoundHandler = (_req: Request, res: Response): void => {
  sendError(res, 'Not found', 404, 'NOT_FOUND');
};

export const errorHandler = (
  err: Error,
  _req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _next: express.NextFunction,
): void => {
  console.error(err);

  if (err instanceof UserServiceError) {
    sendError(res, err.message, err.statusCode, err.code);
    return;
  }

  if (err.name === 'ValidationError') {
    sendError(res, err.message, 400, 'VALIDATION_ERROR');
    return;
  }

  sendError(res, 'Internal server error');
};
