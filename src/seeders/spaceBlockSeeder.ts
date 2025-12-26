import dotenv from 'dotenv';
import path from 'path';
// Configure dotenv BEFORE any other imports that might use env vars
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

import { Space, SpaceBlock } from '../models';

async function seedSpaceBlocks() {
  try {
    console.log('🔄 Starting space block seeding...');

    // Check if space blocks already exist
    const existingSpaceBlocks = await SpaceBlock.countDocuments();
    if (existingSpaceBlocks > 0) {
      console.log(`📋 Found ${existingSpaceBlocks} existing space blocks. Deleting them...`);
      await SpaceBlock.deleteMany({});
    }

    const spaces = await Space.find({});
    if (spaces.length === 0) {
      console.log('⚠️  No spaces found. Please run space seeder first.');
      return;
    }

    const spaceBlocksToCreate = [];

    // Create a space block for the first space
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(14, 0, 0, 0);
    const tomorrowEnd = new Date(tomorrow.getTime() + 2 * 60 * 60 * 1000);

    spaceBlocksToCreate.push({
      spaceId: spaces[0]._id,
      startTime: tomorrow,
      endTime: tomorrowEnd,
      reason: 'Maintenance',
    });

    await SpaceBlock.insertMany(spaceBlocksToCreate);

    console.log('🎉 Space block seeding completed successfully!');
  } catch (error) {
    console.error('❌ Error seeding space blocks:', error);
    throw error;
  }
}

export default seedSpaceBlocks;
