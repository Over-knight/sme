import mongoose, { Document, Schema, Model } from 'mongoose';
import { BookingStatus } from '../types/spaceEnums';
import type { ContactInfo } from '../types/space.d';

export interface IBookingDocument extends Document {
  spaceId: mongoose.Types.ObjectId;
  userId?: mongoose.Types.ObjectId;
  startTime: Date;
  endTime: Date;
  status: BookingStatus;
  totalCost: number;
  contactInfo: ContactInfo;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

interface IBookingModel extends Model<IBookingDocument> {
  checkAvailability(
    spaceId: string,
    startTime: Date,
    endTime: Date,
    excludeBookingId?: string,
  ): Promise<boolean>;
}

const contactInfoSchema = new Schema<ContactInfo>(
  {
    name: {
      type: String,
      required: [true, 'Contact name is required'],
      trim: true,
      maxlength: [100, 'Contact name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Contact email is required'],
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    phone: {
      type: String,
      required: [true, 'Contact phone is required'],
      trim: true,
      match: [/^[+]?[1-9][\d]{0,15}$/, 'Please provide a valid phone number'],
    },
  },
  { _id: false },
);

const bookingSchema = new Schema<IBookingDocument>(
  {
    spaceId: {
      type: Schema.Types.ObjectId,
      ref: 'Space',
      required: [true, 'Space ID is required'],
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: false, // Optional for event bookings
    },
    startTime: {
      type: Date,
      required: [true, 'Start time is required'],
      validate: {
        validator: function (this: IBookingDocument, startTime: Date) {
          return startTime >= new Date();
        },
        message: 'Start time must be in the future',
      },
    },
    endTime: {
      type: Date,
      required: [true, 'End time is required'],
      validate: {
        validator: function (this: IBookingDocument, endTime: Date) {
          return endTime > this.startTime;
        },
        message: 'End time must be after start time',
      },
    },
    status: {
      type: String,
      enum: Object.values(BookingStatus),
      default: BookingStatus.PENDING,
    },
    totalCost: {
      type: Number,
      required: [true, 'Total cost is required'],
      min: [0, 'Total cost cannot be negative'],
    },
    contactInfo: {
      type: contactInfoSchema,
      required: [true, 'Contact information is required'],
    },
    deletedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: function (_doc, ret) {
        ret.id = ret._id;
        delete ret._id;
        delete (ret as any).__v;
        return ret;
      },
    },
  },
);

// Indexes for performance optimization
bookingSchema.index({ spaceId: 1 });
bookingSchema.index({ userId: 1 });
bookingSchema.index({ status: 1 });
bookingSchema.index({ startTime: 1 });
bookingSchema.index({ endTime: 1 });
bookingSchema.index({ createdAt: -1 });
bookingSchema.index({ deletedAt: 1 });

// Compound indexes for common queries
bookingSchema.index({ spaceId: 1, startTime: 1, endTime: 1 });
bookingSchema.index({ spaceId: 1, status: 1 });
bookingSchema.index({ userId: 1, status: 1 });
bookingSchema.index({ startTime: 1, endTime: 1 });

// Index for overlap detection queries
bookingSchema.index({
  spaceId: 1,
  startTime: 1,
  endTime: 1,
  status: 1,
});

// Pre-save middleware to prevent overlapping bookings
bookingSchema.pre('save', async function (next) {
  const booking = this as IBookingDocument;

  // Only check for overlaps if the booking is not cancelled
  if (booking.status === BookingStatus.CANCELLED) {
    return next();
  }

  try {
    // Check for overlapping bookings for the same space
    const overlappingBookings = await mongoose.model('Booking').find({
      _id: { $ne: booking._id }, // Exclude current booking for updates
      spaceId: booking.spaceId,
      status: { $in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
      $or: [
        // New booking starts during existing booking
        {
          startTime: { $lte: booking.startTime },
          endTime: { $gt: booking.startTime },
        },
        // New booking ends during existing booking
        {
          startTime: { $lt: booking.endTime },
          endTime: { $gte: booking.endTime },
        },
        // New booking completely contains existing booking
        {
          startTime: { $gte: booking.startTime },
          endTime: { $lte: booking.endTime },
        },
        // Existing booking completely contains new booking
        {
          startTime: { $lte: booking.startTime },
          endTime: { $gte: booking.endTime },
        },
      ],
    });

    if (overlappingBookings.length > 0) {
      const error = new Error('Booking conflicts with existing reservation');
      (error as any).name = 'ValidationError';
      (error as any).code = 'BOOKING_CONFLICT';
      return next(error);
    }

    next();
  } catch (error) {
    next(error as Error);
  }
});

// Static method to check availability
bookingSchema.statics.checkAvailability = async function (
  spaceId: string,
  startTime: Date,
  endTime: Date,
  excludeBookingId?: string,
) {
  const query: any = {
    spaceId: new mongoose.Types.ObjectId(spaceId),
    status: { $in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
    $or: [
      {
        startTime: { $lte: startTime },
        endTime: { $gt: startTime },
      },
      {
        startTime: { $lt: endTime },
        endTime: { $gte: endTime },
      },
      {
        startTime: { $gte: startTime },
        endTime: { $lte: endTime },
      },
      {
        startTime: { $lte: startTime },
        endTime: { $gte: endTime },
      },
    ],
  };

  if (excludeBookingId) {
    query._id = { $ne: new mongoose.Types.ObjectId(excludeBookingId) };
  }

  const conflictingBookings = await this.find(query);
  return conflictingBookings.length === 0;
};

export const Booking = mongoose.model<IBookingDocument, IBookingModel>('Booking', bookingSchema);
