import dotenv from 'dotenv';
import path from 'path';
// Configure dotenv BEFORE any other imports that might use env vars
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

import { Booking, CheckIn } from '../models';

async function seedCheckIns() {
  try {
    console.log('🔄 Starting check-in seeding...');

    // Check if check-ins already exist
    const existingCheckIns = await CheckIn.countDocuments();
    if (existingCheckIns > 0) {
      console.log(`📋 Found ${existingCheckIns} existing check-ins. Deleting them...`);
      await CheckIn.deleteMany({});
    }

    const bookings = await Booking.find({}).populate('userId');
    if (bookings.length === 0) {
      console.log('⚠️  No bookings found. Please run booking seeder first.');
      return;
    }

    const checkInsToCreate = [];

    // Create a check-in for the first booking with a user
    const bookingWithUser = bookings.find((booking) => booking.userId);
    if (bookingWithUser) {
      checkInsToCreate.push({
        bookingId: bookingWithUser._id,
        userId: (bookingWithUser.userId as any)._id,
        checkInTime: bookingWithUser.startTime,
      });
    }

    await CheckIn.insertMany(checkInsToCreate);

    console.log('🎉 Check-in seeding completed successfully!');
  } catch (error) {
    console.error('❌ Error seeding check-ins:', error);
    throw error;
  }
}

export default seedCheckIns;
