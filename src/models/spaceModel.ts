import mongoose, { Document, Schema } from 'mongoose';
import { SpaceType, SpaceStatus } from '../types/spaceEnums';

export interface ISpaceDocument extends Document {
  name: string;
  type: SpaceType;
  capacity: number;
  hourly_rate: number;
  daily_rate: number;
  monthly_rate: number;
  features: string[];
  status: SpaceStatus;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const spaceSchema = new Schema<ISpaceDocument>(
  {
    name: {
      type: String,
      required: [true, 'Space name is required'],
      trim: true,
      maxlength: [100, 'Space name cannot exceed 100 characters'],
    },
    type: {
      type: String,
      enum: Object.values(SpaceType),
      required: [true, 'Space type is required'],
    },
    capacity: {
      type: Number,
      required: [true, 'Space capacity is required'],
      min: [1, 'Capacity must be at least 1'],
      max: [1000, 'Capacity cannot exceed 1000'],
    },
    hourly_rate: {
      type: Number,
      required: [true, 'Hourly rate is required'],
      min: [0, 'Hourly rate cannot be negative'],
    },
    daily_rate: {
      type: Number,
      min: [0, 'Daily rate cannot be negative'],
    },
    monthly_rate: {
      type: Number,
      min: [0, 'Monthly rate cannot be negative'],
    },
    features: {
      type: [String],
      default: [],
      validate: {
        validator: function (value: string[]) {
          // Ensure no empty or whitespace-only strings
          return (
            Array.isArray(value) && value.every((v) => typeof v === 'string' && v.trim().length > 0)
          );
        },
        message: 'Features cannot contain empty strings',
      },
    },
    status: {
      type: String,
      enum: Object.values(SpaceStatus),
      default: SpaceStatus.AVAILABLE,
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
spaceSchema.index({ type: 1 });
spaceSchema.index({ status: 1 });
spaceSchema.index({ capacity: 1 });
spaceSchema.index({ hourly_rate: 1 });
spaceSchema.index({ daily_rate: 1 });
spaceSchema.index({ monthly_rate: 1 });
spaceSchema.index({ type: 1, status: 1 }); // Compound index for common queries
spaceSchema.index({ deletedAt: 1 });

// Text index for search functionality
spaceSchema.index({ name: 'text', features: 'text' });

export const Space = mongoose.model<ISpaceDocument>('Space', spaceSchema);
