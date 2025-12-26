import mongoose from 'mongoose';
import { CheckIn, ICheckInDocument, CheckInMethod } from '../models/checkInModel';
import { Booking } from '../models/bookingModel';
import { CoworkingBookingModel, CoworkingBookingStatus } from '../models/coworkingBookingModel';
import { Space } from '../models/spaceModel';
import { BookingStatus } from '../types/spaceEnums';

export interface CheckInData {
  spaceId: string;
  userId: string;
  bookingId?: string;
  method?: CheckInMethod;
  nfcTagId?: string;
  qrCodeId?: string;
}

export interface CheckOutData {
  spaceId: string;
  userId: string;
  method?: CheckInMethod;
}

export interface OccupancyData {
  spaceId: string;
  currentOccupancy: number;
  capacity: number;
  checkedInUsers: Array<{
    userId: string;
    checkInTime: Date;
    bookingId?: string;
  }>;
}

export interface UsageAnalytics {
  spaceId: string;
  totalCheckIns: number;
  averageDuration: number; // in minutes
  peakHours: Array<{ hour: number; count: number }>;
  dailyUsage: Array<{ date: string; count: number }>;
  autoCheckOutCount: number;
}

class CheckInService {
  /**
   * Check in a user to a space
   */
  async checkIn(data: CheckInData): Promise<ICheckInDocument> {
    const { spaceId, userId, bookingId, method = CheckInMethod.API, nfcTagId, qrCodeId } = data;

    // Verify space exists
    const space = await Space.findById(spaceId);
    if (!space) {
      throw new Error('Space not found');
    }

    // Check if user already checked in to this space without checking out
    const existingCheckIn = await CheckIn.findOne({
      userId: new mongoose.Types.ObjectId(userId),
      spaceId: new mongoose.Types.ObjectId(spaceId),
      checkOutTime: { $exists: false },
    });

    if (existingCheckIn) {
      throw new Error('You are already checked in to this space. Please check out first.');
    }

    // If booking ID is provided, verify booking exists and is valid
    let validBooking = null;
    if (bookingId) {
      // Check regular booking
      const booking = await Booking.findById(bookingId);
      if (booking) {
        if (booking.userId?.toString() !== userId) {
          throw new Error('This booking does not belong to you');
        }
        if (booking.status !== BookingStatus.CONFIRMED) {
          throw new Error('Booking must be confirmed to check in');
        }
        if (booking.spaceId.toString() !== spaceId) {
          throw new Error('Booking is not for this space');
        }
        
        const now = new Date();
        if (now < booking.startTime) {
          throw new Error('Check-in time has not started yet');
        }
        if (now > booking.endTime) {
          throw new Error('Booking has expired');
        }
        
        validBooking = booking;
      } else {
        // Check coworking booking
        const coworkingBooking = await CoworkingBookingModel.findById(bookingId);
        if (coworkingBooking) {
          if (coworkingBooking.user.toString() !== userId) {
            throw new Error('This booking does not belong to you');
          }
          if (coworkingBooking.status !== CoworkingBookingStatus.CONFIRMED && 
              coworkingBooking.status !== CoworkingBookingStatus.ACTIVE) {
            throw new Error('Booking must be confirmed or active to check in');
          }
          
          validBooking = coworkingBooking;
        }
      }

      if (!validBooking) {
        throw new Error('Valid booking not found');
      }
    }

    // Create check-in record
    const checkInRecord = await CheckIn.create({
      bookingId: bookingId ? new mongoose.Types.ObjectId(bookingId) : undefined,
      userId: new mongoose.Types.ObjectId(userId),
      spaceId: new mongoose.Types.ObjectId(spaceId),
      checkInTime: new Date(),
      checkInMethod: method,
      nfcTagId,
      qrCodeId,
    });

    return checkInRecord;
  }

  /**
   * Check out a user from a space
   */
  async checkOut(data: CheckOutData): Promise<ICheckInDocument> {
    const { spaceId, userId, method = CheckInMethod.API } = data;

    // Find active check-in
    const checkInRecord = await CheckIn.findOne({
      userId: new mongoose.Types.ObjectId(userId),
      spaceId: new mongoose.Types.ObjectId(spaceId),
      checkOutTime: { $exists: false },
    });

    if (!checkInRecord) {
      throw new Error('No active check-in found for this space');
    }

    // Update check-out time
    checkInRecord.checkOutTime = new Date();
    checkInRecord.checkOutMethod = method;
    await checkInRecord.save();

    return checkInRecord;
  }

  /**
   * Get current occupancy for a space
   */
  async getCurrentOccupancy(spaceId: string): Promise<OccupancyData> {
    const space = await Space.findById(spaceId);
    if (!space) {
      throw new Error('Space not found');
    }

    const checkedInRecords = await CheckIn.find({
      spaceId: new mongoose.Types.ObjectId(spaceId),
      checkOutTime: { $exists: false },
    })
      .populate('userId', 'name email')
      .lean();

    return {
      spaceId,
      currentOccupancy: checkedInRecords.length,
      capacity: space.capacity,
      checkedInUsers: checkedInRecords.map((record: any) => ({
        userId: record.userId._id.toString(),
        checkInTime: record.checkInTime,
        bookingId: record.bookingId?.toString(),
      })),
    };
  }

  /**
   * Auto check-out users after business hours
   */
  async autoCheckOutAfterHours(businessEndHour: number = 18): Promise<number> {
    const now = new Date();
    const currentHour = now.getHours();

    // Only run if past business hours
    if (currentHour < businessEndHour) {
      return 0;
    }

    // Find all active check-ins from previous day or earlier
    const cutoffTime = new Date();
    cutoffTime.setHours(businessEndHour, 0, 0, 0);

    const activeCheckIns = await CheckIn.find({
      checkOutTime: { $exists: false },
      checkInTime: { $lt: cutoffTime },
    });

    let count = 0;
    for (const checkIn of activeCheckIns) {
      checkIn.checkOutTime = cutoffTime;
      checkIn.autoCheckOut = true;
      checkIn.checkOutMethod = CheckInMethod.API;
      await checkIn.save();
      count++;
    }

    return count;
  }

  /**
   * Get usage analytics for a space
   */
  async getUsageAnalytics(
    spaceId: string,
    startDate?: Date,
    endDate?: Date,
  ): Promise<UsageAnalytics> {
    const space = await Space.findById(spaceId);
    if (!space) {
      throw new Error('Space not found');
    }

    const query: any = {
      spaceId: new mongoose.Types.ObjectId(spaceId),
      checkOutTime: { $exists: true },
    };

    if (startDate || endDate) {
      query.checkInTime = {};
      if (startDate) query.checkInTime.$gte = startDate;
      if (endDate) query.checkInTime.$lte = endDate;
    }

    const checkIns = await CheckIn.find(query).lean();

    // Calculate total check-ins
    const totalCheckIns = checkIns.length;

    // Calculate average duration
    let totalDuration = 0;
    checkIns.forEach((checkIn: any) => {
      if (checkIn.checkOutTime) {
        const duration = checkIn.checkOutTime.getTime() - checkIn.checkInTime.getTime();
        totalDuration += duration;
      }
    });
    const averageDuration = totalCheckIns > 0 ? totalDuration / totalCheckIns / 60000 : 0;

    // Calculate peak hours
    const hourCounts: { [key: number]: number } = {};
    checkIns.forEach((checkIn: any) => {
      const hour = checkIn.checkInTime.getHours();
      hourCounts[hour] = (hourCounts[hour] || 0) + 1;
    });
    const peakHours = Object.entries(hourCounts)
      .map(([hour, count]) => ({ hour: parseInt(hour), count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // Calculate daily usage
    const dailyCounts: { [key: string]: number } = {};
    checkIns.forEach((checkIn: any) => {
      const date = checkIn.checkInTime.toISOString().split('T')[0];
      dailyCounts[date] = (dailyCounts[date] || 0) + 1;
    });
    const dailyUsage = Object.entries(dailyCounts)
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // Count auto check-outs
    const autoCheckOutCount = checkIns.filter((checkIn: any) => checkIn.autoCheckOut).length;

    return {
      spaceId,
      totalCheckIns,
      averageDuration: Math.round(averageDuration),
      peakHours,
      dailyUsage,
      autoCheckOutCount,
    };
  }

  /**
   * Verify NFC tag is valid for a space
   */
  async verifyNFCTag(spaceId: string, nfcTagId: string): Promise<boolean> {
    const space = await Space.findById(spaceId);
    if (!space) {
      return false;
    }
    // In a real implementation, you would check against registered NFC tags
    // For now, we'll just verify the tag format
    return Boolean(nfcTagId && nfcTagId.length > 0);
  }

  /**
   * Verify QR code is valid for a space
   */
  async verifyQRCode(spaceId: string, qrCodeId: string): Promise<boolean> {
    const space = await Space.findById(spaceId);
    if (!space) {
      return false;
    }
    // In a real implementation, you would check against generated QR codes
    // For now, we'll just verify the code format
    return Boolean(qrCodeId && qrCodeId.length > 0);
  }

  /**
   * Get check-in history for a user
   */
  async getUserCheckInHistory(
    userId: string,
    limit: number = 10,
  ): Promise<ICheckInDocument[]> {
    return await CheckIn.find({
      userId: new mongoose.Types.ObjectId(userId),
    })
      .sort({ checkInTime: -1 })
      .limit(limit)
      .populate('spaceId', 'name type') as ICheckInDocument[];
  }
}

export const checkInService = new CheckInService();
