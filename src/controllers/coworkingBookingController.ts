import { Request, Response } from 'express';
import { coworkingBookingService } from '../services/coworkingBookingService';
import { creditService } from '../services/creditService';
import { sendSuccess, sendError } from '../utils/response';
import { CoworkingBookingType } from '../models/coworkingBookingModel';

export const createCoworkingBooking = async (req: Request, res: Response) => {
  try {
    const { bookingType, date, month, year, paymentIntentId, useCredits } = req.body;
    const userId = (req as any).user.id;

    const booking = await coworkingBookingService.createBooking({
      userId,
      bookingType,
      date: new Date(date),
      month,
      year,
      paymentIntentId,
      useCredits,
    });
    
    sendSuccess(res, 'Booking created successfully', booking, 201);
  } catch (error: any) {
    sendError(res, error.message, error.statusCode || 400);
  }
};

export const getMyBookings = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const { page, limit, status, bookingType } = req.query;

    const options: any = {};
    if (page) options.page = parseInt(page as string);
    if (limit) options.limit = parseInt(limit as string);
    if (status) options.status = status;
    if (bookingType) options.bookingType = bookingType;

    const result = await coworkingBookingService.getUserBookings(userId, options);
    sendSuccess(res, 'Bookings retrieved successfully', result);
  } catch (error: any) {
    sendError(res, error.message, error.statusCode || 400);
  }
};

export const cancelBooking = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { cancellationReason } = req.body;
    const userId = (req as any).user.id;

    const booking = await coworkingBookingService.cancelBooking(userId, id, cancellationReason);
    sendSuccess(res, 'Booking cancelled successfully', booking);
  } catch (error: any) {
    sendError(res, error.message, error.statusCode || 400);
  }
};

export const getBookingStats = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const stats = await coworkingBookingService.getUserBookingStats(userId);
    sendSuccess(res, 'Booking statistics retrieved successfully', stats);
  } catch (error: any) {
    sendError(res, error.message, error.statusCode || 400);
  }
};

export const getUserCredits = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const credits = await creditService.getUserCredits(userId);
    sendSuccess(res, 'User credits retrieved successfully', credits);
  } catch (error: any) {
    sendError(res, error.message, error.statusCode || 400);
  }
};

export const getBookingCost = async (req: Request, res: Response) => {
  try {
    const { bookingType } = req.query;
    if (!bookingType || !Object.values(CoworkingBookingType).includes(bookingType as CoworkingBookingType)) {
      throw new Error('Valid booking type is required');
    }

    const costInCredits = creditService.calculateBookingCredits(bookingType as CoworkingBookingType);
    sendSuccess(res, 'Booking cost retrieved successfully', {
      bookingType,
      costInCredits,
      costInCurrency: {
        dayPass: 25, // $25 for day pass
        monthly: 500, // $500 for monthly subscription
      },
    });
  } catch (error: any) {
    sendError(res, error.message, error.statusCode || 400);
  }
};