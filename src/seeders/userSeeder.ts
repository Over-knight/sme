import dotenv from 'dotenv';
dotenv.config();

import { connectDB } from '../config/db';
import { User } from '../models/userModel';
import bcrypt from 'bcryptjs';

export async function seedUsers() {
  try {
    await connectDB();

    const existingUser = await User.findOne({ email: 'admin@nithub.com' });
    if (existingUser) {
      console.log('User already exists. Skipping seed.');
      return;
    }

    const hashedPassword = await bcrypt.hash('Admin123!', 10);

    const newUser = await User.create({
      name: 'Admin User',
      email: 'admin@nithub.com',
      passwordHash: hashedPassword,
      isVerified: true,
      twoFactorEnabled: false,
      twoFactorSecret: '',
    });

    console.log('Seed user created:', newUser.email);
  } catch (error) {
    console.error('Error seeding user:', error);
    throw error;
  }
}

// Run if this file is executed directly
if (require.main === module) {
  seedUsers().finally(() => process.exit());
}
