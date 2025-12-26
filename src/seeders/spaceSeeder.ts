import dotenv from 'dotenv';
import path from 'path';
// Configure dotenv BEFORE any other imports that might use env vars
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

import { Space } from '../models';
import { SpaceType, SpaceStatus } from '../types/spaceEnums';

const sampleSpaces = [
  {
    name: 'Open Workspace Zone A',
    type: SpaceType.COWORKING,
    capacity: 20,
    hourly_rate: 15,
    daily_rate: 100,
    monthly_rate: 2000,
    status: SpaceStatus.AVAILABLE,
    features: ['WiFi', 'Power Outlets', 'Natural Light', 'Air Conditioning', 'Printing'],
  },
  {
    name: 'Open Workspace Zone B',
    type: SpaceType.COWORKING,
    capacity: 25,
    hourly_rate: 18,
    daily_rate: 120,
    monthly_rate: 2200,
    status: SpaceStatus.AVAILABLE,
    features: ['WiFi', 'Power Outlets', 'Standing Desks', 'Phone Booth', 'Coffee Station'],
  },
  {
    name: 'Premium Coworking Area',
    type: SpaceType.COWORKING,
    capacity: 15,
    hourly_rate: 25,
    daily_rate: 180,
    monthly_rate: 3000,
    status: SpaceStatus.AVAILABLE,
    features: [
      'WiFi',
      'Power Outlets',
      'Ergonomic Chairs',
      'Monitor Access',
      'Quiet Zone',
      'Premium Coffee',
    ],
  },
  {
    name: 'Executive Boardroom',
    type: SpaceType.BOARDROOM,
    capacity: 12,
    hourly_rate: 75,
    daily_rate: 500,
    monthly_rate: null,
    status: SpaceStatus.AVAILABLE,
    features: [
      'WiFi',
      'Video Conferencing',
      'Whiteboard',
      'Presentation Screen',
      'Conference Phone',
      'Catering Setup',
    ],
  },
  {
    name: 'Meeting Room Alpha',
    type: SpaceType.BOARDROOM,
    capacity: 8,
    hourly_rate: 50,
    daily_rate: 350,
    monthly_rate: null,
    status: SpaceStatus.AVAILABLE,
    features: ['WiFi', 'Video Conferencing', 'Whiteboard', 'Presentation Screen'],
  },
  {
    name: 'Small Meeting Room',
    type: SpaceType.BOARDROOM,
    capacity: 4,
    hourly_rate: 30,
    daily_rate: 200,
    monthly_rate: null,
    status: SpaceStatus.AVAILABLE,
    features: ['WiFi', 'Whiteboard', 'Natural Light'],
  },
  {
    name: 'Main Event Hall',
    type: SpaceType.EVENT,
    capacity: 200,
    hourly_rate: 150,
    daily_rate: 1000,
    monthly_rate: null,
    status: SpaceStatus.AVAILABLE,
    features: [
      'WiFi',
      'Sound System',
      'Stage',
      'Lighting',
      'Projector',
      'Catering Kitchen',
      'Parking',
    ],
  },
  {
    name: 'Workshop Space',
    type: SpaceType.EVENT,
    capacity: 50,
    hourly_rate: 80,
    daily_rate: 550,
    monthly_rate: null,
    status: SpaceStatus.AVAILABLE,
    features: ['WiFi', 'Sound System', 'Whiteboard', 'Moveable Tables', 'Presentation Screen'],
  },
  {
    name: 'Seminar Room',
    type: SpaceType.EVENT,
    capacity: 30,
    hourly_rate: 60,
    daily_rate: 400,
    monthly_rate: null,
    status: SpaceStatus.AVAILABLE,
    features: ['WiFi', 'Sound System', 'Projector', 'Flipchart', 'Air Conditioning'],
  },
  {
    name: 'Innovation Lab',
    type: SpaceType.COWORKING,
    capacity: 10,
    hourly_rate: 35,
    daily_rate: 250,
    monthly_rate: 4000,
    status: SpaceStatus.MAINTENANCE,
    features: [
      'WiFi',
      'Power Outlets',
      'Prototype Tools',
      'Whiteboard',
      '3D Printer Access',
      'Tech Support',
    ],
  },
];

async function seedSpaces() {
  try {
    console.log('🔄 Starting space seeding...');

    // Check if spaces already exist
    const existingSpaces = await Space.countDocuments();
    if (existingSpaces > 0) {
      console.log(`📋 Found ${existingSpaces} existing spaces. Deleting them...`);
      await Space.deleteMany({});
    }

    // Create spaces
    const createdSpaces = await Space.insertMany(sampleSpaces);
    console.log(`✅ Successfully created ${createdSpaces.length} spaces:`);

    createdSpaces.forEach((space) => {
      console.log(`   - ${space.name} (${space.type}) - ${space.hourly_rate}/hour`);
    });

    console.log('🎉 Space seeding completed successfully!');
  } catch (error) {
    console.error('❌ Error seeding spaces:', error);
    throw error;
  }
}

export default seedSpaces;
