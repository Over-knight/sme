import mongoose, { Document, Schema } from 'mongoose';

export enum CheckInMethod {
  API = 'api',
  NFC = 'nfc',
  QR_CODE = 'qr_code',
}

export interface ICheckInDocument extends Document {
  bookingId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  spaceId: mongoose.Types.ObjectId;
  checkInTime: Date;
  checkOutTime?: Date;
  checkInMethod: CheckInMethod;
  checkOutMethod?: CheckInMethod;
  autoCheckOut?: boolean;
  nfcTagId?: string;
  qrCodeId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const checkInSchema = new Schema<ICheckInDocument>(
  {
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      required: [true, 'Booking ID is required'],
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
    },
    spaceId: {
      type: Schema.Types.ObjectId,
      ref: 'Space',
      required: [true, 'Space ID is required'],
    },
    checkInTime: {
      type: Date,
      default: Date.now,
    },
    checkOutTime: {
      type: Date,
    },
    checkInMethod: {
      type: String,
      enum: Object.values(CheckInMethod),
      default: CheckInMethod.API,
    },
    checkOutMethod: {
      type: String,
      enum: Object.values(CheckInMethod),
    },
    autoCheckOut: {
      type: Boolean,
      default: false,
    },
    nfcTagId: {
      type: String,
    },
    qrCodeId: {
      type: String,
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

checkInSchema.index({ bookingId: 1 });
checkInSchema.index({ userId: 1 });
checkInSchema.index({ spaceId: 1 });
checkInSchema.index({ checkInTime: 1 });
checkInSchema.index({ checkOutTime: 1 });
checkInSchema.index({ spaceId: 1, checkOutTime: 1 });

export const CheckIn = mongoose.model<ICheckInDocument>('CheckIn', checkInSchema);
