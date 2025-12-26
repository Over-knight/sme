
import { CoworkingBookingModel, CoworkingBookingType, CoworkingBookingStatus } from '../models/coworkingBookingModel';
import { User } from '../models/userModel';
import { sendBookingConfirmationEmail, sendBookingCancellationEmail } from '../utils/email';
import { creditService } from './creditService';

interface CreateBookingParams {
  userId: string;
  bookingType: CoworkingBookingType;
  date: Date;
  month?: number;
  year?: number;
  paymentIntentId?: string;
  useCredits?: boolean;
}


class CoworkingBookingService {
  /**
   * Create a new coworking booking with comprehensive validation
   */
  public async createBooking(params: CreateBookingParams) {
    const { userId, bookingType, date, month, year, paymentIntentId, useCredits = false } = params;

    // Validate user exists and is active
    const user = await User.findById(userId);
    if (!user || !user.isActive) {
      throw new Error('User not found or inactive');
    }

    // Check booking limits
    await this.validateBookingLimits(userId, bookingType, date, month, year);

    // Handle payment - either credits or payment intent
    if (useCredits) {
      // Validate and process credit payment
      const hasEnoughCredits = await creditService.hasEnoughCredits(userId, bookingType);
      if (!hasEnoughCredits) {
        const requiredCredits = creditService.calculateBookingCredits(bookingType);
        const userCredits = await creditService.getUserCredits(userId);
        throw new Error(`Insufficient credits. Required: ${requiredCredits}, Available: ${userCredits.balance}`);
      }
    } else {
      // Validate payment for monthly subscriptions
      if (bookingType === CoworkingBookingType.MONTHLY) {
        await this.validateMonthlyPayment(userId, paymentIntentId);
      }
    }

    // Create the booking
    const booking = new CoworkingBookingModel({
      user: userId,
      bookingType,
      bookingDate: date,
      month,
      year,
      status: CoworkingBookingStatus.CONFIRMED,
      paymentIntentId,
      creditsUsed: useCredits ? creditService.calculateBookingCredits(bookingType) : 0,
      bookingLimit: {
        maxDailyBookings: 5,
        maxMonthlyBookings: 20,
        currentDailyCount: 0,
        currentMonthlyCount: 0,
      },
    });

    await booking.save();

    // Process payment (credits or payment intent)
    if (useCredits) {
      await creditService.processBookingPayment(userId, bookingType, (booking._id as any).toString());
    }

    // Update user's booking counts
    await this.updateUserBookingCounts(userId, bookingType, date, month, year);

    // Send confirmation email
    try {
      await sendBookingConfirmationEmail(user.email, {
        bookingType: bookingType,
        bookingDate: date.toISOString(),
        bookingId: (booking._id as any).toString(),
        userName: user.firstName,
      });
    } catch (error) {
      console.error('Failed to send confirmation email:', error);
      // Don't fail the booking if email fails
    }

    return booking;
  }

  /**
   * Get user's bookings with pagination and filtering
   */
  public async getUserBookings(userId: string, options: {
    page?: number;
    limit?: number;
    status?: CoworkingBookingStatus;
    bookingType?: CoworkingBookingType;
  } = {}) {
    const { page = 1, limit = 10, status, bookingType } = options;
    const skip = (page - 1) * limit;

    const query: any = { user: userId };
    if (status) query.status = status;
    if (bookingType) query.bookingType = bookingType;

    const bookings = await CoworkingBookingModel
      .find(query)
      .sort({ bookingDate: -1 })
      .skip(skip)
      .limit(limit)
      .populate('user', 'name email');

    const total = await CoworkingBookingModel.countDocuments(query);

    return {
      bookings,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Cancel a booking with proper validation and notifications
   */
  public async cancelBooking(userId: string, bookingId: string, cancellationReason?: string) {
    const booking = await CoworkingBookingModel.findById(bookingId);

    if (!booking) {
      throw new Error('Booking not found');
    }

    if (booking.user.toString() !== userId) {
      throw new Error('You are not authorized to cancel this booking');
    }

    if (booking.status === CoworkingBookingStatus.CANCELLED) {
      throw new Error('Booking is already cancelled');
    }

    if (booking.status === CoworkingBookingStatus.COMPLETED) {
      throw new Error('Cannot cancel a completed booking');
    }

    // Cancellation policy: 24-hour notice
    const now = new Date();
    const bookingDate = new Date(booking.bookingDate);
    const diff = bookingDate.getTime() - now.getTime();
    const diffHours = Math.ceil(diff / (1000 * 60 * 60));

    if (diffHours < 24) {
      throw new Error('Cannot cancel booking less than 24 hours in advance');
    }

    // Update booking status
    booking.status = CoworkingBookingStatus.CANCELLED;
    booking.cancelledAt = new Date();
    booking.cancellationReason = cancellationReason;
    await booking.save();

    // Process refund if credits were used
    if (booking.creditsUsed && booking.creditsUsed > 0) {
      await creditService.processBookingRefund(userId, booking.bookingType, (booking._id as any).toString());
    }

    // Update user's booking counts (decrement)
    await this.updateUserBookingCounts(userId, booking.bookingType, booking.bookingDate, booking.month, booking.year, true);

    // Send cancellation email
    try {
      const user = await User.findById(userId);
      if (user) {
        await sendBookingCancellationEmail(user.email, {
          bookingType: booking.bookingType,
          bookingDate: booking.bookingDate.toISOString(),
          bookingId: (booking._id as any).toString(),
          userName: user.firstName,
          cancellationReason,
        });
      }
    } catch (error) {
      console.error('Failed to send cancellation email:', error);
      // Don't fail the cancellation if email fails
    }

    return booking;
  }

  /**
   * Validate booking limits to prevent abuse
   */
  private async validateBookingLimits(
    userId: string,
    bookingType: CoworkingBookingType,
    date: Date,
    month?: number,
    year?: number
  ): Promise<void> {
    const now = new Date();
    const bookingDate = new Date(date);

    if (bookingType === CoworkingBookingType.DAY_PASS) {
      // Check daily booking limit
      const startOfDay = new Date(bookingDate);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(bookingDate);
      endOfDay.setHours(23, 59, 59, 999);

      const dailyBookings = await CoworkingBookingModel.countDocuments({
        user: userId,
        bookingType: CoworkingBookingType.DAY_PASS,
        bookingDate: { $gte: startOfDay, $lte: endOfDay },
        status: { $in: [CoworkingBookingStatus.CONFIRMED, CoworkingBookingStatus.ACTIVE] },
      });

      if (dailyBookings >= 5) { // Max 5 day passes per day
        throw new Error('Daily booking limit exceeded. Maximum 5 day passes per day allowed.');
      }
    } else if (bookingType === CoworkingBookingType.MONTHLY) {
      // Check monthly booking limit
      if (!month || !year) {
        throw new Error('Month and year are required for monthly bookings');
      }

      const monthlyBookings = await CoworkingBookingModel.countDocuments({
        user: userId,
        bookingType: CoworkingBookingType.MONTHLY,
        month,
        year,
        status: { $in: [CoworkingBookingStatus.CONFIRMED, CoworkingBookingStatus.ACTIVE] },
      });

      if (monthlyBookings >= 1) { // Max 1 monthly subscription per month
        throw new Error('Monthly booking limit exceeded. Only one monthly subscription per month allowed.');
      }
    }

    // Check overall monthly booking limit (all types combined)
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();
    
    const monthlyTotalBookings = await CoworkingBookingModel.countDocuments({
      user: userId,
      month: currentMonth,
      year: currentYear,
      status: { $in: [CoworkingBookingStatus.CONFIRMED, CoworkingBookingStatus.ACTIVE] },
    });

    if (monthlyTotalBookings >= 20) { // Max 20 bookings per month total
      throw new Error('Monthly booking limit exceeded. Maximum 20 bookings per month allowed.');
    }
  }

  /**
   * Validate payment for monthly subscriptions
   */
  private async validateMonthlyPayment(_userId: string, paymentIntentId?: string): Promise<void> {
    if (!paymentIntentId) {
      throw new Error('Payment intent ID is required for monthly subscriptions');
    }

    // TODO: Implement actual payment validation with payment provider
    // For now, we'll just check if the paymentIntentId exists and is valid format
    if (paymentIntentId.length < 10) {
      throw new Error('Invalid payment intent ID');
    }

    // In a real implementation, you would:
    // 1. Verify the payment intent with your payment provider (Stripe, PayPal, etc.)
    // 2. Check that the payment amount matches the monthly subscription cost
    // 3. Ensure the payment status is 'succeeded'
    // 4. Verify the payment was made by the authenticated user
  }

  /**
   * Update user's booking counts
   */
  private async updateUserBookingCounts(
    userId: string,
    bookingType: CoworkingBookingType,
    _date: Date,
    _month?: number,
    _year?: number,
    isCancellation: boolean = false
  ): Promise<void> {
    // This method would typically update user statistics or credits
    // For now, we'll just log the action
    console.log(`Booking count update for user ${userId}: ${bookingType} ${isCancellation ? 'cancelled' : 'created'}`);
  }

  /**
   * Get booking statistics for a user
   */
  public async getUserBookingStats(userId: string) {
    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();

    const stats = await CoworkingBookingModel.aggregate([
      { $match: { user: userId } },
      {
        $group: {
          _id: null,
          totalBookings: { $sum: 1 },
          confirmedBookings: {
            $sum: { $cond: [{ $eq: ['$status', CoworkingBookingStatus.CONFIRMED] }, 1, 0] }
          },
          cancelledBookings: {
            $sum: { $cond: [{ $eq: ['$status', CoworkingBookingStatus.CANCELLED] }, 1, 0] }
          },
          dayPassBookings: {
            $sum: { $cond: [{ $eq: ['$bookingType', CoworkingBookingType.DAY_PASS] }, 1, 0] }
          },
          monthlyBookings: {
            $sum: { $cond: [{ $eq: ['$bookingType', CoworkingBookingType.MONTHLY] }, 1, 0] }
          },
        }
      }
    ]);

    const currentMonthBookings = await CoworkingBookingModel.countDocuments({
      user: userId,
      month: currentMonth,
      year: currentYear,
      status: { $in: [CoworkingBookingStatus.CONFIRMED, CoworkingBookingStatus.ACTIVE] },
    });

    return {
      ...stats[0] || {
        totalBookings: 0,
        confirmedBookings: 0,
        cancelledBookings: 0,
        dayPassBookings: 0,
        monthlyBookings: 0,
      },
      currentMonthBookings,
      limits: {
        maxDailyBookings: 5,
        maxMonthlyBookings: 20,
        maxTotalMonthlyBookings: 20,
      },
    };
  }
}

export const coworkingBookingService = new CoworkingBookingService();
