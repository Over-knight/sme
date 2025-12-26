import mongoose, { Document, Schema } from 'mongoose';

export interface ISpaceBlockDocument extends Document {
  spaceId: mongoose.Types.ObjectId;
  startTime: Date;
  endTime: Date;
  reason: string;
  createdAt: Date;
  updatedAt: Date;
}

const spaceBlockSchema = new Schema<ISpaceBlockDocument>(
  {
    spaceId: {
      type: Schema.Types.ObjectId,
      ref: 'Space',
      required: [true, 'Space ID is required'],
    },
    startTime: {
      type: Date,
      required: [true, 'Start time is required'],
    },
    endTime: {
      type: Date,
      required: [true, 'End time is required'],
    },
    reason: {
      type: String,
      required: [true, 'Reason is required'],
      trim: true,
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

spaceBlockSchema.index({ spaceId: 1, startTime: 1, endTime: 1 });

export const SpaceBlock = mongoose.model<ISpaceBlockDocument>('SpaceBlock', spaceBlockSchema);
