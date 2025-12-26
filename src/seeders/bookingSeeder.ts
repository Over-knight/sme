import dotenv from 'dotenv';
import path from 'path';
// Configure dotenv BEFORE any other imports that might use env vars
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

import { Space, Booking, User } from '../models';
import { BookingStatus, SpaceType } from '../types/spaceEnums';

// Sample contact info for bookings without user accounts
const sampleContacts = [
  { name: 'John Smith', email: 'john.smith@example.com', phone: '+1234567890' },
  { name: 'Sarah Johnson', email: 'sarah.j@company.com', phone: '+1234567891' },
  { name: 'Michael Brown', email: 'm.brown@startup.io', phone: '+1234567892' },
  { name: 'Emily Davis', email: 'emily.davis@freelance.com', phone: '+1234567893' },
  { name: 'David Wilson', email: 'david.w@techcorp.com', phone: '+1234567894' },
];

function getRandomContact() {
  return sampleContacts[Math.floor(Math.random() * sampleContacts.length)];
}

function getRandomFutureDate(daysFromNow: number = 1, maxDaysFromNow: number = 30) {
  const start = new Date();
  start.setDate(start.getDate() + daysFromNow);
  start.setHours(start.getHours() + 1); // Ensure start time is in the future

  const end = new Date();
  end.setDate(end.getDate() + maxDaysFromNow);

  const randomTime = start.getTime() + Math.random() * (end.getTime() - start.getTime());
  const randomDate = new Date(randomTime);

  // Round to nearest hour
  randomDate.setMinutes(0, 0, 0);

  return randomDate;
}

function calculateTotalCost(hourlyRate: number, startTime: Date, endTime: Date): number {
  const durationHours = (endTime.getTime() - startTime.getTime()) / (1000 * 60 * 60);
  return Math.round(hourlyRate * durationHours * 100) / 100; // Round to 2 decimal places
}

async function seedBookings() {
  try {
    console.log('🔄 Starting booking seeding...');

    // Check if bookings already exist
    const existingBookings = await Booking.countDocuments();
    if (existingBookings > 0) {
      console.log(`📋 Found ${existingBookings} existing bookings. Deleting them...`);
      await Booking.deleteMany({});
    }

    // Get all spaces and users
    const spaces = await Space.find({ status: 'available' });
    const users = await User.find();

    if (spaces.length === 0) {
      console.log('⚠️  No available spaces found. Please run space seeder first.');
      return;
    }

    console.log(`📍 Found ${spaces.length} spaces and ${users.length} users`);

    const bookingsToCreate = [];

    // Create various types of bookings
    for (let i = 0; i < 20; i++) {
      const space = spaces[Math.floor(Math.random() * spaces.length)];
      const startTime = getRandomFutureDate(1, 15);

      // Different duration based on space type
      let duration: number;
      switch (space.type) {
        case SpaceType.COWORKING:
          duration = Math.random() < 0.5 ? 4 : 8; // 4 or 8 hours
          break;
        case SpaceType.BOARDROOM:
          duration = Math.floor(Math.random() * 4) + 1; // 1-4 hours
          break;
        case SpaceType.EVENT:
          duration = Math.floor(Math.random() * 6) + 3; // 3-8 hours
          break;
        default:
          duration = 2;
      }

      const endTime = new Date(startTime.getTime() + duration * 60 * 60 * 1000);
      const totalCost = calculateTotalCost(space.hourly_rate, startTime, endTime);

      // Randomly assign user (70% chance) or use contact info only
      const hasUser = Math.random() < 0.7 && users.length > 0;
      const userId = hasUser ? users[Math.floor(Math.random() * users.length)]._id : undefined;

      // Random status distribution
      const statusRand = Math.random();
      let status: BookingStatus;
      if (statusRand < 0.1) {
        status = BookingStatus.CANCELLED;
      } else if (statusRand < 0.2) {
        status = BookingStatus.COMPLETED;
      } else if (statusRand < 0.6) {
        status = BookingStatus.CONFIRMED;
      } else {
        status = BookingStatus.PENDING;
      }

      bookingsToCreate.push({
        spaceId: space._id,
        userId,
        startTime,
        endTime,
        status,
        totalCost,
        contactInfo: getRandomContact(),
      });
    }

    // Add some specific scenarios for testing

    // 1. Upcoming confirmed booking for testing availability
    const testSpace = spaces[0];
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(10, 0, 0, 0);
    const tomorrowEnd = new Date(tomorrow.getTime() + 2 * 60 * 60 * 1000);

    bookingsToCreate.push({
      spaceId: testSpace._id,
      userId: users.length > 0 ? users[0]._id : undefined,
      startTime: tomorrow,
      endTime: tomorrowEnd,
      status: BookingStatus.CONFIRMED,
      totalCost: calculateTotalCost(testSpace.hourly_rate, tomorrow, tomorrowEnd),
      contactInfo: {
        name: 'Test User',
        email: 'test@example.com',
        phone: '+1234567899',
      },
    });

    // Create bookings with error handling for conflicts
    let successCount = 0;
    let conflictCount = 0;

    for (const bookingData of bookingsToCreate) {
      try {
        const booking = new Booking(bookingData);
        await booking.save();
        successCount++;
      } catch (error: any) {
        if (error.code === 'BOOKING_CONFLICT') {
          conflictCount++;
          console.log(`⚠️  Skipped conflicting booking for space ${bookingData.spaceId}`);
        } else {
          console.error('❌ Error creating booking:', error.message);
        }
      }
    }

    console.log(`✅ Successfully created ${successCount} bookings`);
    if (conflictCount > 0) {
      console.log(`⚠️  Skipped ${conflictCount} conflicting bookings`);
    }

    // Show summary by status
    const statusCounts = await Booking.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    console.log('\n📊 Booking Summary:');
    statusCounts.forEach(({ _id, count }) => {
      console.log(`   - ${_id}: ${count}`);
    });

    console.log('🎉 Booking seeding completed successfully!');
  } catch (error) {
    console.error('❌ Error seeding bookings:', error);
    throw error;
  }
}

export default seedBookings;
