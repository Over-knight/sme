import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

import { connectDB } from '../config/db';
import { seedUsers } from './userSeeder';
import seedSpaces from './spaceSeeder';
import seedBookings from './bookingSeeder';
import seedSpaceBlocks from './spaceBlockSeeder';
import seedCheckIns from './checkInSeeder';

export const runAllSeeders = async (): Promise<void> => {
  try {
    console.log('🚀 Starting comprehensive database seeding...\n');

    await connectDB();

    console.log('1️⃣ Seeding users...');
    await seedUsers();

    console.log('\n2️⃣ Seeding spaces...');
    await seedSpaces();

    console.log('\n3️⃣ Seeding bookings...');
    await seedBookings();

    console.log('\n4️⃣ Seeding space blocks...');
    await seedSpaceBlocks();

    console.log('\n5️⃣ Seeding check-ins...');
    await seedCheckIns();

    console.log('\n🎉 All seeders completed successfully!');
    console.log('\n📋 Database is now populated with:');
    console.log('   ✅ Sample users');
    console.log('   ✅ Various space types (coworking, boardrooms, events)');
    console.log('   ✅ Sample bookings with different statuses');
    console.log('   ✅ Sample space blocks');
    console.log('   ✅ Sample check-ins');
    console.log('\n🔧 You can now test the booking system with realistic data!');
  } catch (error) {
    console.error('❌ Error running seeders:', error);
    throw error;
  } finally {
    process.exit(0);
  }
};

runAllSeeders();
