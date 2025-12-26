// Load environment variables first, before any other imports
import dotenv from 'dotenv';
import path from 'path';

// Explicitly set the path to the .env file and load it
const envPath = path.resolve(process.cwd(), '.env');
const result = dotenv.config({ path: envPath });

if (result.error) {
  console.error('❌ Failed to load .env file:', result.error);
} else {
  console.log('✅ Environment variables loaded from:', envPath);
}

// Verify MONGO_URI is loaded
if (!process.env.MONGO_URI && !process.env.DATABASE_URL) {
  console.error('❌ MONGO_URI or DATABASE_URL not found in environment variables');
  console.log(
    'Available env vars:',
    Object.keys(process.env).filter((key) => key.includes('MONGO') || key.includes('DATABASE')),
  );
  process.exit(1);
}

// Now import modules that depend on environment variables
import { connectDB } from '../src/config/db';
import { Space } from '../src/models/spaceModel';
import { Booking } from '../src/models/bookingModel';

/**
 * Database Migration Script
 * Creates all necessary indexes for Space and Booking models
 * Run this script when deploying to production or setting up a new environment
 */

async function createIndexes() {
  try {
    console.log('🔄 Starting database migration...');

    await connectDB();
    console.log('✅ Connected to MongoDB');

    console.log('\n📊 Creating Space indexes...');

    // Space indexes
    await Space.collection.createIndex({ type: 1 });
    console.log('   ✅ Created index: { type: 1 }');

    await Space.collection.createIndex({ isActive: 1 });
    console.log('   ✅ Created index: { isActive: 1 }');

    await Space.collection.createIndex({ capacity: 1 });
    console.log('   ✅ Created index: { capacity: 1 }');

    await Space.collection.createIndex({ hourlyRate: 1 });
    console.log('   ✅ Created index: { hourlyRate: 1 }');

    await Space.collection.createIndex({ type: 1, isActive: 1 });
    console.log('   ✅ Created compound index: { type: 1, isActive: 1 }');

    await Space.collection.createIndex(
      {
        name: 'text',
        amenities: 'text',
      },
      {
        name: 'space_text_search',
      },
    );
    console.log('   ✅ Created text index: { name: "text", amenities: "text" }');

    console.log('\n📊 Creating Booking indexes...');

    // Booking indexes
    await Booking.collection.createIndex({ spaceId: 1 });
    console.log('   ✅ Created index: { spaceId: 1 }');

    await Booking.collection.createIndex({ userId: 1 });
    console.log('   ✅ Created index: { userId: 1 }');

    await Booking.collection.createIndex({ status: 1 });
    console.log('   ✅ Created index: { status: 1 }');

    await Booking.collection.createIndex({ startTime: 1 });
    console.log('   ✅ Created index: { startTime: 1 }');

    await Booking.collection.createIndex({ endTime: 1 });
    console.log('   ✅ Created index: { endTime: 1 }');

    await Booking.collection.createIndex({ createdAt: -1 });
    console.log('   ✅ Created index: { createdAt: -1 }');

    // Compound indexes
    await Booking.collection.createIndex({
      spaceId: 1,
      startTime: 1,
      endTime: 1,
    });
    console.log('   ✅ Created compound index: { spaceId: 1, startTime: 1, endTime: 1 }');

    await Booking.collection.createIndex({
      spaceId: 1,
      status: 1,
    });
    console.log('   ✅ Created compound index: { spaceId: 1, status: 1 }');

    await Booking.collection.createIndex({
      userId: 1,
      status: 1,
    });
    console.log('   ✅ Created compound index: { userId: 1, status: 1 }');

    await Booking.collection.createIndex({
      startTime: 1,
      endTime: 1,
    });
    console.log('   ✅ Created compound index: { startTime: 1, endTime: 1 }');

    // Critical index for overlap detection
    await Booking.collection.createIndex(
      {
        spaceId: 1,
        startTime: 1,
        endTime: 1,
        status: 1,
      },
      {
        name: 'booking_overlap_detection',
      },
    );
    console.log(
      '   ✅ Created overlap detection index: { spaceId: 1, startTime: 1, endTime: 1, status: 1 }',
    );

    console.log('\n📋 Index Summary:');

    // Get index information
    const spaceIndexes = await Space.collection.indexes();
    const bookingIndexes = await Booking.collection.indexes();

    console.log(`   📊 Space collection: ${spaceIndexes.length} indexes`);
    spaceIndexes.forEach((index) => {
      const keys = Object.keys(index.key)
        .map((key) => `${key}: ${index.key[key]}`)
        .join(', ');
      console.log(`      - { ${keys} }${index.name ? ` (${index.name})` : ''}`);
    });

    console.log(`   📊 Booking collection: ${bookingIndexes.length} indexes`);
    bookingIndexes.forEach((index) => {
      const keys = Object.keys(index.key)
        .map((key) => `${key}: ${index.key[key]}`)
        .join(', ');
      console.log(`      - { ${keys} }${index.name ? ` (${index.name})` : ''}`);
    });

    console.log('\n🎉 Database migration completed successfully!');
    console.log('\n🔍 Performance Tips:');
    console.log('   - Use { type: "coworking", isActive: true } for active coworking spaces');
    console.log('   - Use { spaceId: ObjectId, status: "confirmed" } for confirmed bookings');
    console.log(
      '   - Use text search with { $text: { $search: "wifi coffee" } } for amenity search',
    );
    console.log('   - Use { startTime: { $gte: date1, $lt: date2 } } for date range queries');
  } catch (error) {
    console.error('❌ Database migration failed:', error);
    throw error;
  } finally {
    process.exit(0);
  }
}

// Run the migration
if (require.main === module) {
  createIndexes().catch(console.error);
}

export default createIndexes;
