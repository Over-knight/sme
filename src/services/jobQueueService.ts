import { guestBookingService } from './guestBookingService';
import { checkInService } from './checkInService';
import * as cron from 'node-cron';

/**
 * Job Queue Service for background tasks
 */
export class JobQueueService {
  private cleanupJobRunning = false;
  private autoCheckoutJobRunning = false;

  /**
   * Initialize scheduled jobs
   */
  public initializeJobs(): void {
    // Clean up expired sessions every 5 minutes
    cron.schedule('*/5 * * * *', this.cleanupExpiredSessions.bind(this), {
      name: 'cleanup-expired-sessions',
    });

    // Auto checkout after business hours (runs daily at 6 PM)
    cron.schedule('0 18 * * *', this.autoCheckoutAfterHours.bind(this), {
      name: 'auto-checkout-after-hours',
    });

    console.log('✅ Job queue service initialized with scheduled tasks');
  }

  /**
   * Clean up expired guest booking sessions
   */
  private async cleanupExpiredSessions(): Promise<void> {
    if (this.cleanupJobRunning) {
      console.log('⏭️ Skipping cleanup job - already running');
      return;
    }

    this.cleanupJobRunning = true;
    console.log('🧹 Starting cleanup of expired booking sessions...');

    try {
      const result = await guestBookingService.cleanupExpiredSessions();
      if (result.deletedCount > 0) {
        console.log(`✅ Cleaned up ${result.deletedCount} expired booking sessions`);
      }
    } catch (error) {
      console.error('❌ Error during session cleanup:', error);
    } finally {
      this.cleanupJobRunning = false;
    }
  }

  /**
   * Auto checkout users after business hours
   */
  private async autoCheckoutAfterHours(): Promise<void> {
    if (this.autoCheckoutJobRunning) {
      console.log('⏭️ Skipping auto-checkout job - already running');
      return;
    }

    this.autoCheckoutJobRunning = true;
    console.log('🔄 Starting auto-checkout after business hours...');

    try {
      const businessEndHour = parseInt(process.env.BUSINESS_END_HOUR || '18');
      const count = await checkInService.autoCheckOutAfterHours(businessEndHour);
      if (count > 0) {
        console.log(`✅ Auto checked out ${count} users after business hours`);
      }
    } catch (error) {
      console.error('❌ Error during auto-checkout:', error);
    } finally {
      this.autoCheckoutJobRunning = false;
    }
  }

  /**
   * Manual cleanup trigger (for testing or manual operations)
   */
  public async triggerCleanup(): Promise<{ deletedCount: number }> {
    console.log('🧹 Manual cleanup triggered...');
    return await guestBookingService.cleanupExpiredSessions();
  }

  /**
   * Manual auto-checkout trigger (for testing or manual operations)
   */
  public async triggerAutoCheckout(): Promise<number> {
    console.log('🔄 Manual auto-checkout triggered...');
    const businessEndHour = parseInt(process.env.BUSINESS_END_HOUR || '18');
    return await checkInService.autoCheckOutAfterHours(businessEndHour);
  }

  /**
   * Get job queue status
   */
  public getStatus(): { 
    cleanupJobRunning: boolean;
    autoCheckoutJobRunning: boolean;
    totalJobs: number;
  } {
    return {
      cleanupJobRunning: this.cleanupJobRunning,
      autoCheckoutJobRunning: this.autoCheckoutJobRunning,
      totalJobs: 2,
    };
  }

  /**
   * Stop all scheduled jobs
   */
  public stopJobs(): void {
    cron.getTasks().forEach((task: any, name: string) => {
      task.stop();
      console.log(`🛑 Stopped job: ${name}`);
    });
  }
}

export const jobQueueService = new JobQueueService();