import mongoose, { Document, Schema } from 'mongoose';

/**
 * Interface for guest booking session document
 */
export interface IGuestBookingSessionDocument extends Document {
  sessionId: string;
  spaceId: mongoose.Types.ObjectId;
  guestInfo: {
    name: string;
    email: string;
    phone: string;
  };
  bookingDetails: {
    startTime: Date;
    endTime: Date;
    totalCost: number;
  };
  status: 'initialized' | 'payment_pending' | 'confirmed' | 'expired';
  paymentDetails?: {
    paymentIntentId: string;
    idempotencyKey: string;
  };
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const guestBookingSessionSchema = new Schema<IGuestBookingSessionDocument>(
  {
    sessionId: {
      type: String,
      required: [true, 'Session ID is required'],
      unique: true,
      index: true,
    },
    spaceId: {
      type: Schema.Types.ObjectId,
      ref: 'Space',
      required: [true, 'Space ID is required'],
      index: true,
    },
    guestInfo: {
      name: {
        type: String,
        required: [true, 'Guest name is required'],
        trim: true,
        maxlength: [100, 'Name cannot exceed 100 characters'],
      },
      email: {
        type: String,
        required: [true, 'Guest email is required'],
        trim: true,
        lowercase: true,
        match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
      },
      phone: {
        type: String,
        required: [true, 'Guest phone is required'],
        trim: true,
        match: [/^[+]?[1-9][\d]{0,15}$/, 'Please provide a valid phone number'],
      },
    },
    bookingDetails: {
      startTime: {
        type: Date,
        required: [true, 'Start time is required'],
        validate: {
          validator: function (this: IGuestBookingSessionDocument, startTime: Date) {
            return startTime >= new Date();
          },
          message: 'Start time must be in the future',
        },
      },
      endTime: {
        type: Date,
        required: [true, 'End time is required'],
        validate: {
          validator: function (this: IGuestBookingSessionDocument, endTime: Date) {
            return endTime > this.bookingDetails.startTime;
          },
          message: 'End time must be after start time',
        },
      },
      totalCost: {
        type: Number,
        required: [true, 'Total cost is required'],
        min: [0, 'Total cost cannot be negative'],
      },
    },
    status: {
      type: String,
      enum: ['initialized', 'payment_pending', 'confirmed', 'expired'],
      default: 'initialized',
      index: true,
    },
    paymentDetails: {
      paymentIntentId: {
        type: String,
        sparse: true,
      },
      idempotencyKey: {
        type: String,
        sparse: true,
      },
    },
    expiresAt: {
      type: Date,
      required: [true, 'Expiration time is required'],
      index: { expireAfterSeconds: 0 }, // MongoDB TTL index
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

// Compound indexes for efficient queries
guestBookingSessionSchema.index({ spaceId: 1, status: 1 });
guestBookingSessionSchema.index({ sessionId: 1, status: 1 });
guestBookingSessionSchema.index({ expiresAt: 1, status: 1 });

export const GuestBookingSession = mongoose.model<IGuestBookingSessionDocument>(
  'GuestBookingSession',
  guestBookingSessionSchema,
);