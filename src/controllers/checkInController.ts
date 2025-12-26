import { Request, Response } from 'express';
import { checkInService } from '../services/checkInService';
import { CheckInMethod } from '../models/checkInModel';
import type { ErrorResponse } from '../types/validation';

/**
 * Check in to a space
 */
export const checkInToSpace = async (req: Request, res: Response): Promise<void> => {
  try {
    const { spaceId } = req.params;
    const { bookingId, method, nfcTagId, qrCodeId } = req.body;
    const userId = (req as any).user?.id || (req as any).user?._id;

    if (!userId) {
      const errorResponse: ErrorResponse = {
        success: false,
        message: 'User not authenticated',
        code: 'UNAUTHORIZED',
      };
      res.status(401).json(errorResponse);
      return;
    }

    // If NFC method, verify NFC tag
    if (method === CheckInMethod.NFC && nfcTagId) {
      const isValid = await checkInService.verifyNFCTag(spaceId, nfcTagId);
      if (!isValid) {
        const errorResponse: ErrorResponse = {
          success: false,
          message: 'Invalid NFC tag for this space',
          code: 'INVALID_NFC_TAG',
        };
        res.status(400).json(errorResponse);
        return;
      }
    }

    // If QR code method, verify QR code
    if (method === CheckInMethod.QR_CODE && qrCodeId) {
      const isValid = await checkInService.verifyQRCode(spaceId, qrCodeId);
      if (!isValid) {
        const errorResponse: ErrorResponse = {
          success: false,
          message: 'Invalid QR code for this space',
          code: 'INVALID_QR_CODE',
        };
        res.status(400).json(errorResponse);
        return;
      }
    }

    const checkIn = await checkInService.checkIn({
      spaceId,
      userId: userId.toString(),
      bookingId,
      method: method || CheckInMethod.API,
      nfcTagId,
      qrCodeId,
    });

    res.status(201).json({
      success: true,
      message: 'Checked in successfully',
      data: checkIn,
    });
  } catch (error: any) {
    const errorResponse: ErrorResponse = {
      success: false,
      message: error.message || 'Failed to check in',
      code: 'CHECK_IN_FAILED',
    };
    res.status(400).json(errorResponse);
  }
};

/**
 * Check out from a space
 */
export const checkOutFromSpace = async (req: Request, res: Response): Promise<void> => {
  try {
    const { spaceId } = req.params;
    const { method } = req.body;
    const userId = (req as any).user?.id || (req as any).user?._id;

    if (!userId) {
      const errorResponse: ErrorResponse = {
        success: false,
        message: 'User not authenticated',
        code: 'UNAUTHORIZED',
      };
      res.status(401).json(errorResponse);
      return;
    }

    const checkOut = await checkInService.checkOut({
      spaceId,
      userId: userId.toString(),
      method: method || CheckInMethod.API,
    });

    res.status(200).json({
      success: true,
      message: 'Checked out successfully',
      data: checkOut,
    });
  } catch (error: any) {
    const errorResponse: ErrorResponse = {
      success: false,
      message: error.message || 'Failed to check out',
      code: 'CHECK_OUT_FAILED',
    };
    res.status(400).json(errorResponse);
  }
};

/**
 * Get current occupancy for a space
 */
export const getSpaceOccupancy = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const occupancy = await checkInService.getCurrentOccupancy(id);

    res.status(200).json({
      success: true,
      data: occupancy,
    });
  } catch (error: any) {
    const errorResponse: ErrorResponse = {
      success: false,
      message: error.message || 'Failed to get occupancy',
      code: 'GET_OCCUPANCY_FAILED',
    };
    res.status(400).json(errorResponse);
  }
};

/**
 * Get usage analytics for a space
 */
export const getSpaceUsageAnalytics = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { startDate, endDate } = req.query;

    const start = startDate ? new Date(startDate as string) : undefined;
    const end = endDate ? new Date(endDate as string) : undefined;

    const analytics = await checkInService.getUsageAnalytics(id, start, end);

    res.status(200).json({
      success: true,
      data: analytics,
    });
  } catch (error: any) {
    const errorResponse: ErrorResponse = {
      success: false,
      message: error.message || 'Failed to get usage analytics',
      code: 'GET_ANALYTICS_FAILED',
    };
    res.status(400).json(errorResponse);
  }
};

/**
 * Verify NFC tag for a space
 */
export const verifyNFCTag = async (req: Request, res: Response): Promise<void> => {
  try {
    const { spaceId } = req.params;
    const { nfcTagId } = req.body;

    if (!nfcTagId) {
      const errorResponse: ErrorResponse = {
        success: false,
        message: 'NFC tag ID is required',
        code: 'MISSING_NFC_TAG',
      };
      res.status(400).json(errorResponse);
      return;
    }

    const isValid = await checkInService.verifyNFCTag(spaceId, nfcTagId);

    res.status(200).json({
      success: true,
      data: { valid: isValid },
    });
  } catch (error: any) {
    const errorResponse: ErrorResponse = {
      success: false,
      message: error.message || 'Failed to verify NFC tag',
      code: 'VERIFY_NFC_FAILED',
    };
    res.status(400).json(errorResponse);
  }
};

/**
 * Verify QR code for a space
 */
export const verifyQRCode = async (req: Request, res: Response): Promise<void> => {
  try {
    const { spaceId } = req.params;
    const { qrCodeId } = req.body;

    if (!qrCodeId) {
      const errorResponse: ErrorResponse = {
        success: false,
        message: 'QR code ID is required',
        code: 'MISSING_QR_CODE',
      };
      res.status(400).json(errorResponse);
      return;
    }

    const isValid = await checkInService.verifyQRCode(spaceId, qrCodeId);

    res.status(200).json({
      success: true,
      data: { valid: isValid },
    });
  } catch (error: any) {
    const errorResponse: ErrorResponse = {
      success: false,
      message: error.message || 'Failed to verify QR code',
      code: 'VERIFY_QR_FAILED',
    };
    res.status(400).json(errorResponse);
  }
};

/**
 * Get user's check-in history
 */
export const getUserCheckInHistory = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?.id || (req as any).user?._id;
    const limit = parseInt(req.query.limit as string) || 10;

    if (!userId) {
      const errorResponse: ErrorResponse = {
        success: false,
        message: 'User not authenticated',
        code: 'UNAUTHORIZED',
      };
      res.status(401).json(errorResponse);
      return;
    }

    const history = await checkInService.getUserCheckInHistory(userId.toString(), limit);

    res.status(200).json({
      success: true,
      data: history,
    });
  } catch (error: any) {
    const errorResponse: ErrorResponse = {
      success: false,
      message: error.message || 'Failed to get check-in history',
      code: 'GET_HISTORY_FAILED',
    };
    res.status(400).json(errorResponse);
  }
};
