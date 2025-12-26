
import { Schema, model, Document, Types } from 'mongoose';

export enum CoworkingBookingType {
  DAY_PASS = 'day_pass',
  MONTHLY = 'monthly',
}

export enum CoworkingBookingStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  CANCELLED = 'cancelled',
  ACTIVE = 'active',
  COMPLETED = 'completed',
}

export interface CoworkingBooking extends Document {
  user: Types.ObjectId;
  bookingType: CoworkingBookingType;
  bookingDate: Date;
  month?: number;
  year?: number;
  status: CoworkingBookingStatus;
  paymentIntentId?: string;
  cancellationReason?: string;
  cancelledAt?: Date;
  creditsUsed?: number;
  isRecurring?: boolean;
  parentBookingId?: Types.ObjectId;
  bookingLimit?: {
    maxDailyBookings: number;
    maxMonthlyBookings: number;
    currentDailyCount: number;
    currentMonthlyCount: number;
  };
}

const coworkingBookingSchema = new Schema<CoworkingBooking>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    bookingType: {
      type: String,
      enum: Object.values(CoworkingBookingType),
      required: true,
    },
    bookingDate: { type: Date, required: true },
    month: { type: Number },
    year: { type: Number },
    status: {
      type: String,
      enum: Object.values(CoworkingBookingStatus),
      default: CoworkingBookingStatus.PENDING,
    },
    paymentIntentId: { type: String },
    cancellationReason: { type: String },
    cancelledAt: { type: Date },
    creditsUsed: { type: Number, default: 0 },
    isRecurring: { type: Boolean, default: false },
    parentBookingId: { type: Schema.Types.ObjectId, ref: 'CoworkingBooking' },
    bookingLimit: {
      maxDailyBookings: { type: Number, default: 5 },
      maxMonthlyBookings: { type: Number, default: 20 },
      currentDailyCount: { type: Number, default: 0 },
      currentMonthlyCount: { type: Number, default: 0 },
    },
  },
  { timestamps: true }
);

// Indexes for better query performance
coworkingBookingSchema.index({ user: 1, bookingDate: 1 });
coworkingBookingSchema.index({ user: 1, status: 1 });
coworkingBookingSchema.index({ bookingType: 1, bookingDate: 1 });
coworkingBookingSchema.index({ month: 1, year: 1 });

export const CoworkingBookingModel = model<CoworkingBooking>(
  'CoworkingBooking',
  coworkingBookingSchema
);
