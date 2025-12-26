export enum SpaceType {
  COWORKING = 'coworking',
  EVENT = 'event',
  BOARDROOM = 'boardroom',
}

export enum BookingStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  CANCELLED = 'cancelled',
  COMPLETED = 'completed',
}

export interface ContactInfo {
  name: string;
  email: string;
  phone: string;
}

export interface ISpace {
  id: string;
  name: string;
  type: SpaceType;
  capacity: number;
  hourlyRate: number;
  isActive: boolean;
  amenities: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface IBooking {
  id: string;
  spaceId: string;
  userId?: string; // Optional for event bookings
  startTime: Date;
  endTime: Date;
  status: BookingStatus;
  totalCost: number;
  contactInfo: ContactInfo;
  createdAt: Date;
  updatedAt: Date;
}
