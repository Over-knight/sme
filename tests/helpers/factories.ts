/**
 * Type-safe test factory functions and helpers
 */
import { User, IUser } from '../../src/models/userModel';
import { Space, ISpaceDocument } from '../../src/models/spaceModel';
import { Booking, IBookingDocument } from '../../src/models/bookingModel';
import { UserRole } from '../../src/types/role';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

/**
 * User factory options interface
 */
export interface CreateUserOptions {
  firstName?: string;
  lastName?: string;
  email?: string;
  password?: string;
  role?: UserRole;
  isVerified?: boolean;
  twoFactorEnabled?: boolean;
}

/**
 * Create a test user with type safety
 */
export const createTestUser = async (options: CreateUserOptions = {}): Promise<IUser> => {
  const defaultPassword = 'Password123!';
  
  const user = await User.create({
    firstName: options.firstName || 'Test',
    lastName: options.lastName || 'User',
    email: options.email || `test-${new mongoose.Types.ObjectId().toString()}@example.com`,
    passwordHash: options.password ? await bcrypt.hash(options.password, 10) : await bcrypt.hash(defaultPassword, 10),
    role: options.role || UserRole.MEMBER,
    isVerified: options.isVerified !== undefined ? options.isVerified : true,
    twoFactorEnabled: options.twoFactorEnabled || false,
  });

  return user;
};

/**
 * Space factory options interface
 */
export interface CreateSpaceOptions {
  name?: string;
  capacity?: number;
  location?: string;
  description?: string;
  createdBy?: mongoose.Types.ObjectId | string;
  isActive?: boolean;
}

/**
 * Create a test space with type safety
 */
export const createTestSpace = async (options: CreateSpaceOptions = {}): Promise<ISpaceDocument> => {
  const space = await Space.create({
    name: options.name || 'Test Space',
    capacity: options.capacity || 10,
    location: options.location || 'Test Location',
    description: options.description || 'Test Description',
    createdBy: options.createdBy || new mongoose.Types.ObjectId(),
    isActive: options.isActive !== undefined ? options.isActive : true,
  });

  return space;
};

/**
 * Booking factory options interface
 */
export interface CreateBookingOptions {
  user?: mongoose.Types.ObjectId | string;
  space?: mongoose.Types.ObjectId | string;
  startTime?: Date;
  endTime?: Date;
  purpose?: string;
  status?: string;
}

/**
 * Create a test booking with type safety
 */
export const createTestBooking = async (options: CreateBookingOptions = {}): Promise<IBookingDocument> => {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  
  const booking = await Booking.create({
    user: options.user || new mongoose.Types.ObjectId(),
    space: options.space || new mongoose.Types.ObjectId(),
    startTime: options.startTime || now,
    endTime: options.endTime || tomorrow,
    purpose: options.purpose || 'Test Purpose',
    status: options.status || 'confirmed',
  });

  return booking;
};
