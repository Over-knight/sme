# Database Models

This directory contains the Mongoose models for the Space Management application.

## Models

### User Model (`userModel.ts`)

Represents users in the system with authentication capabilities.

**Fields:**

- `email` - User's email address (unique)
- `name` - User's full name
- `passwordHash` - Hashed password
- `oauthProvider` - OAuth provider (optional)
- `oauthId` - OAuth provider ID (optional)
- `isVerified` - Email verification status
- `verificationToken` - Email verification token (optional)
- `twoFactorEnabled` - 2FA status
- `twoFactorSecret` - 2FA secret (optional)
- `refreshToken` - JWT refresh token (optional)
- `createdAt` - Creation timestamp
- `updatedAt` - Last update timestamp

### Space Model (`spaceModel.ts`)

Represents bookable spaces in the system.

**Fields:**

- `name` - Space name (max 100 characters)
- `type` - Space type enum (COWORKING, EVENT, BOARDROOM)
- `capacity` - Maximum occupancy (1-1000)
- `hourlyRate` - Price per hour (non-negative)
- `isActive` - Whether the space is available for booking
- `amenities` - Array of available amenities
- `createdAt` - Creation timestamp
- `updatedAt` - Last update timestamp

**Indexes:**

- `type` - For filtering by space type
- `isActive` - For finding active spaces
- `capacity` - For capacity-based queries
- `hourlyRate` - For price-based queries
- `type + isActive` - Compound index for common queries
- Text index on `name` and `amenities` for search

### Booking Model (`bookingModel.ts`)

Represents space reservations with conflict prevention.

**Fields:**

- `spaceId` - Reference to Space model
- `userId` - Reference to User model (optional for event bookings)
- `startTime` - Booking start time (must be in future)
- `endTime` - Booking end time (must be after start)
- `status` - Booking status enum (PENDING, CONFIRMED, CANCELLED, COMPLETED)
- `totalCost` - Total booking cost (non-negative)
- `contactInfo` - Contact information object:
  - `name` - Contact person name
  - `email` - Contact email
  - `phone` - Contact phone number
- `createdAt` - Creation timestamp
- `updatedAt` - Last update timestamp

**Indexes:**

- `spaceId` - For space-specific queries
- `userId` - For user-specific queries
- `status` - For status-based filtering
- `startTime` - For time-based queries
- `endTime` - For time-based queries
- `createdAt` - For chronological ordering
- Compound indexes for common query patterns
- Special index for overlap detection

**Overlap Prevention:**
The booking model includes pre-save middleware that prevents overlapping bookings for the same space, except when one booking is cancelled.

**Static Methods:**

- `checkAvailability(spaceId, startTime, endTime, excludeBookingId?)` - Check if a time slot is available

## Enums

### SpaceType

```typescript
enum SpaceType {
  COWORKING = 'coworking',
  EVENT = 'event',
  BOARDROOM = 'boardroom',
}
```

### BookingStatus

```typescript
enum BookingStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  CANCELLED = 'cancelled',
  COMPLETED = 'completed',
}
```

## Usage

```typescript
import { Space, Booking, User } from './models/index.js';
import { SpaceType, BookingStatus } from './types/space.d.js';

// Create a space
const space = await Space.create({
  name: 'Conference Room A',
  type: SpaceType.BOARDROOM,
  capacity: 12,
  hourlyRate: 75,
  amenities: ['Video Conferencing', 'Whiteboard'],
});

// Check availability
const isAvailable = await Booking.checkAvailability(space._id.toString(), startTime, endTime);

// Create a booking
if (isAvailable) {
  const booking = await Booking.create({
    spaceId: space._id,
    startTime,
    endTime,
    totalCost: 150,
    contactInfo: {
      name: 'John Doe',
      email: 'john@example.com',
      phone: '+1234567890',
    },
  });
}
```

## Database Constraints

1. **Unique Constraints:**
   - User email must be unique

2. **Validation Constraints:**
   - Space capacity: 1-1000
   - Hourly rate: non-negative
   - Booking start time: must be in future
   - Booking end time: must be after start time
   - Contact email: valid email format
   - Contact phone: valid phone format

3. **Business Logic Constraints:**
   - No overlapping bookings for the same space (except cancelled bookings)
   - All string fields are trimmed
   - Amenities cannot contain empty strings

## Testing

Each model has comprehensive test coverage including:

- Validation tests
- Constraint tests
- Business logic tests
- Database operation tests
- Index performance tests

Run tests with:

```bash
npm test
```
