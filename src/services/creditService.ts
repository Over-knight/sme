import { User } from '../models/userModel';
import { CoworkingBookingType } from '../models/coworkingBookingModel';

interface CreditTransaction {
  amount: number;
  type: 'earned' | 'spent' | 'refunded' | 'bonus';
  description: string;
  bookingId?: string;
}

class CreditService {
  /**
   * Add credits to a user's account
   */
  public async addCredits(userId: string, transaction: CreditTransaction): Promise<void> {
    const user = await User.findById(userId);
    if (!user) {
      throw new Error('User not found');
    }

    const currentCredits = user.credits || 0;
    const newCredits = currentCredits + transaction.amount;

    // Ensure credits don't go negative
    if (newCredits < 0) {
      throw new Error('Insufficient credits');
    }

    user.credits = newCredits;
    user.creditHistory = user.creditHistory || [];
    user.creditHistory.push({
      amount: transaction.amount,
      type: transaction.type,
      description: transaction.description,
      bookingId: transaction.bookingId ? transaction.bookingId as any : undefined,
      createdAt: new Date(),
    });

    await user.save();
  }

  /**
   * Spend credits from a user's account
   */
  public async spendCredits(userId: string, amount: number, description: string, bookingId?: string): Promise<void> {
    await this.addCredits(userId, {
      amount: -amount,
      type: 'spent',
      description,
      bookingId,
    });
  }

  /**
   * Refund credits to a user's account
   */
  public async refundCredits(userId: string, amount: number, description: string, bookingId?: string): Promise<void> {
    await this.addCredits(userId, {
      amount,
      type: 'refunded',
      description,
      bookingId,
    });
  }

  /**
   * Calculate credits required for a booking
   */
  public calculateBookingCredits(bookingType: CoworkingBookingType): number {
    switch (bookingType) {
      case CoworkingBookingType.DAY_PASS:
        return 10; // 10 credits for a day pass
      case CoworkingBookingType.MONTHLY:
        return 200; // 200 credits for monthly subscription
      default:
        return 0;
    }
  }

  /**
   * Check if user has enough credits for a booking
   */
  public async hasEnoughCredits(userId: string, bookingType: CoworkingBookingType): Promise<boolean> {
    const user = await User.findById(userId);
    if (!user) {
      return false;
    }

    const requiredCredits = this.calculateBookingCredits(bookingType);
    const availableCredits = user.credits || 0;

    return availableCredits >= requiredCredits;
  }

  /**
   * Get user's credit balance and history
   */
  public async getUserCredits(userId: string) {
    const user = await User.findById(userId).select('credits creditHistory');
    if (!user) {
      throw new Error('User not found');
    }

    return {
      balance: user.credits || 0,
      history: user.creditHistory || [],
    };
  }

  /**
   * Award bonus credits (for promotions, referrals, etc.)
   */
  public async awardBonusCredits(userId: string, amount: number, description: string): Promise<void> {
    await this.addCredits(userId, {
      amount,
      type: 'bonus',
      description,
    });
  }

  /**
   * Process credit payment for a booking
   */
  public async processBookingPayment(userId: string, bookingType: CoworkingBookingType, bookingId: string): Promise<void> {
    const requiredCredits = this.calculateBookingCredits(bookingType);
    
    if (requiredCredits === 0) {
      return; // No credits required
    }

    const hasEnoughCredits = await this.hasEnoughCredits(userId, bookingType);
    if (!hasEnoughCredits) {
      throw new Error(`Insufficient credits. Required: ${requiredCredits}, Available: ${(await this.getUserCredits(userId)).balance}`);
    }

    await this.spendCredits(
      userId,
      requiredCredits,
      `${bookingType === CoworkingBookingType.DAY_PASS ? 'Day Pass' : 'Monthly Subscription'} booking`,
      bookingId
    );
  }

  /**
   * Process credit refund for a cancelled booking
   */
  public async processBookingRefund(userId: string, bookingType: CoworkingBookingType, bookingId: string): Promise<void> {
    const refundCredits = this.calculateBookingCredits(bookingType);
    
    if (refundCredits === 0) {
      return; // No credits to refund
    }

    await this.refundCredits(
      userId,
      refundCredits,
      `Refund for cancelled ${bookingType === CoworkingBookingType.DAY_PASS ? 'Day Pass' : 'Monthly Subscription'} booking`,
      bookingId
    );
  }

  /**
   * Get credit statistics for admin purposes
   */
  public async getCreditStats() {
    const stats = await User.aggregate([
      {
        $group: {
          _id: null,
          totalUsers: { $sum: 1 },
          totalCreditsInCirculation: { $sum: '$credits' },
          averageCreditsPerUser: { $avg: '$credits' },
        }
      }
    ]);

    const creditTransactions = await User.aggregate([
      { $unwind: { path: '$creditHistory', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: '$creditHistory.type',
          count: { $sum: 1 },
          totalAmount: { $sum: '$creditHistory.amount' },
        }
      }
    ]);

    return {
      ...stats[0] || { totalUsers: 0, totalCreditsInCirculation: 0, averageCreditsPerUser: 0 },
      transactionBreakdown: creditTransactions,
    };
  }
}

export const creditService = new CreditService();