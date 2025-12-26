# Check-In/Check-Out System Documentation

## Overview

The check-in/check-out system provides real-time usage tracking for coworking spaces. Users can check in and out via API, NFC tags, or QR codes, with comprehensive analytics and automatic cleanup features.

## Features

- ✅ **Multiple Check-In Methods**: API, NFC, and QR Code support
- ✅ **Real-time Occupancy Tracking**: Live view of space occupancy
- ✅ **Usage Analytics**: Historical data analysis and patterns
- ✅ **Auto Check-Out**: Automatic checkout after business hours
- ✅ **Booking Validation**: Prevents check-in without valid booking
- ✅ **Edge Case Handling**: Handles forgot-to-checkout scenarios

## API Endpoints

### Check-In Endpoints

#### `POST /api/v1/check-in/:spaceId`
Check in to a coworking space.

**Authentication**: Required

**Request Body**:
```json
{
  "bookingId": "string (optional)",
  "method": "api|nfc|qr_code (default: api)",
  "nfcTagId": "string (required if method is nfc)",
  "qrCodeId": "string (required if method is qr_code)"
}
```

**Response** (201):
```json
{
  "success": true,
  "message": "Checked in successfully",
  "data": {
    "id": "string",
    "bookingId": "string",
    "userId": "string",
    "spaceId": "string",
    "checkInTime": "2024-01-15T10:00:00.000Z",
    "checkInMethod": "api",
    "createdAt": "2024-01-15T10:00:00.000Z",
    "updatedAt": "2024-01-15T10:00:00.000Z"
  }
}
```

**Error Cases**:
- 401: Not authenticated
- 400: Already checked in
- 400: No valid booking
- 400: Booking expired or not started

### Check-Out Endpoints

#### `POST /api/v1/check-out/:spaceId`
Check out from a coworking space.

**Authentication**: Required

**Request Body**:
```json
{
  "method": "api|nfc|qr_code (default: api)"
}
```

**Response** (200):
```json
{
  "success": true,
  "message": "Checked out successfully",
  "data": {
    "id": "string",
    "bookingId": "string",
    "userId": "string",
    "spaceId": "string",
    "checkInTime": "2024-01-15T10:00:00.000Z",
    "checkOutTime": "2024-01-15T14:00:00.000Z",
    "checkInMethod": "api",
    "checkOutMethod": "api",
    "autoCheckOut": false,
    "createdAt": "2024-01-15T10:00:00.000Z",
    "updatedAt": "2024-01-15T14:00:00.000Z"
  }
}
```

**Error Cases**:
- 401: Not authenticated
- 400: No active check-in found

### Occupancy Endpoints

#### `GET /api/v1/spaces/:id/current-occupancy`
Get real-time occupancy information for a space.

**Authentication**: Not required (public endpoint)

**Response** (200):
```json
{
  "success": true,
  "data": {
    "spaceId": "string",
    "currentOccupancy": 5,
    "capacity": 20,
    "checkedInUsers": [
      {
        "userId": "string",
        "checkInTime": "2024-01-15T10:00:00.000Z",
        "bookingId": "string"
      }
    ]
  }
}
```

### Analytics Endpoints

#### `GET /api/v1/spaces/:id/usage-analytics`
Get usage analytics and patterns for a space.

**Authentication**: Not required (public endpoint)

**Query Parameters**:
- `startDate`: ISO date string (optional)
- `endDate`: ISO date string (optional, must be after startDate)

**Response** (200):
```json
{
  "success": true,
  "data": {
    "spaceId": "string",
    "totalCheckIns": 150,
    "averageDuration": 180,
    "peakHours": [
      { "hour": 10, "count": 25 },
      { "hour": 14, "count": 22 },
      { "hour": 9, "count": 20 }
    ],
    "dailyUsage": [
      { "date": "2024-01-15", "count": 15 },
      { "date": "2024-01-16", "count": 18 }
    ],
    "autoCheckOutCount": 3
  }
}
```

### NFC Integration Endpoints

#### `POST /api/v1/nfc/verify/:spaceId`
Verify an NFC tag for a space.

**Authentication**: Required

**Request Body**:
```json
{
  "nfcTagId": "string"
}
```

**Response** (200):
```json
{
  "success": true,
  "data": {
    "valid": true
  }
}
```

### QR Code Integration Endpoints

#### `POST /api/v1/qr/verify/:spaceId`
Verify a QR code for a space.

**Authentication**: Required

**Request Body**:
```json
{
  "qrCodeId": "string"
}
```

**Response** (200):
```json
{
  "success": true,
  "data": {
    "valid": true
  }
}
```

### History Endpoints

#### `GET /api/v1/check-in/history`
Get user's check-in history.

**Authentication**: Required

**Query Parameters**:
- `limit`: Number (default: 10, max: 100)

**Response** (200):
```json
{
  "success": true,
  "data": [
    {
      "id": "string",
      "bookingId": "string",
      "userId": "string",
      "spaceId": {
        "id": "string",
        "name": "Conference Room A",
        "type": "meeting_room"
      },
      "checkInTime": "2024-01-15T10:00:00.000Z",
      "checkOutTime": "2024-01-15T14:00:00.000Z",
      "checkInMethod": "api",
      "checkOutMethod": "api",
      "autoCheckOut": false
    }
  ]
}
```

## Business Logic

### Check-In Validation

The system validates check-ins with the following rules:

1. **User Authentication**: User must be authenticated
2. **No Duplicate Check-Ins**: User cannot check in to same space without checking out first
3. **Valid Booking** (if bookingId provided):
   - Booking must exist and belong to the user
   - Booking must be in CONFIRMED or ACTIVE status
   - Booking must be for the specified space
   - Current time must be within booking time range
4. **Space Capacity**: System tracks but doesn't enforce (configurable)

### Auto Check-Out

The system automatically checks out users in the following scenarios:

1. **After Business Hours**: Scheduled job runs daily at 6 PM (configurable via `BUSINESS_END_HOUR` env var)
2. **Criteria**:
   - User has active check-in (no checkout time)
   - Check-in time is before business end time
   - Sets `autoCheckOut: true` flag

### Edge Cases Handled

1. **Forgot to Check Out**: Auto checkout after business hours
2. **Multiple Active Sessions**: Prevents checking in twice to same space
3. **Expired Bookings**: Validates booking time range
4. **Invalid NFC/QR Codes**: Verifies before allowing check-in
5. **Cancelled Bookings**: Prevents check-in with cancelled bookings

## Background Jobs

### Auto Checkout Job

- **Schedule**: Daily at 6 PM (configurable)
- **Function**: Automatically checks out users who forgot to check out
- **Configuration**: Set `BUSINESS_END_HOUR` environment variable (default: 18)

```env
BUSINESS_END_HOUR=18
```

## Database Schema

### CheckIn Model

```typescript
{
  bookingId: ObjectId (ref: 'Booking'),
  userId: ObjectId (ref: 'User'),
  spaceId: ObjectId (ref: 'Space'),
  checkInTime: Date,
  checkOutTime: Date?,
  checkInMethod: 'api' | 'nfc' | 'qr_code',
  checkOutMethod: 'api' | 'nfc' | 'qr_code'?,
  autoCheckOut: Boolean,
  nfcTagId: String?,
  qrCodeId: String?,
  createdAt: Date,
  updatedAt: Date
}
```

### Indexes

- `bookingId`
- `userId`
- `spaceId`
- `checkInTime`
- `checkOutTime`
- `spaceId + checkOutTime` (compound for occupancy queries)

## Usage Examples

### Basic Check-In Flow

```typescript
// 1. Check in to a space
const checkInResponse = await fetch('/api/v1/check-in/SPACE_ID', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer TOKEN',
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    bookingId: 'BOOKING_ID',
    method: 'api'
  })
});

// 2. Work in the space...

// 3. Check out from the space
const checkOutResponse = await fetch('/api/v1/check-out/SPACE_ID', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer TOKEN',
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    method: 'api'
  })
});
```

### NFC Check-In Flow

```typescript
// 1. Read NFC tag
const nfcTagId = await readNFCTag();

// 2. Verify NFC tag
const verifyResponse = await fetch('/api/v1/nfc/verify/SPACE_ID', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer TOKEN',
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({ nfcTagId })
});

// 3. If valid, check in
if (verifyResponse.data.valid) {
  await fetch('/api/v1/check-in/SPACE_ID', {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer TOKEN',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      bookingId: 'BOOKING_ID',
      method: 'nfc',
      nfcTagId
    })
  });
}
```

### QR Code Check-In Flow

```typescript
// 1. Scan QR code
const qrCodeId = await scanQRCode();

// 2. Verify QR code
const verifyResponse = await fetch('/api/v1/qr/verify/SPACE_ID', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer TOKEN',
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({ qrCodeId })
});

// 3. If valid, check in
if (verifyResponse.data.valid) {
  await fetch('/api/v1/check-in/SPACE_ID', {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer TOKEN',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      bookingId: 'BOOKING_ID',
      method: 'qr_code',
      qrCodeId
    })
  });
}
```

### Real-Time Occupancy Dashboard

```typescript
// Fetch current occupancy every 30 seconds
setInterval(async () => {
  const response = await fetch('/api/v1/spaces/SPACE_ID/current-occupancy');
  const { data } = await response.json();
  
  console.log(`Current Occupancy: ${data.currentOccupancy}/${data.capacity}`);
  console.log(`Occupancy Rate: ${(data.currentOccupancy / data.capacity * 100).toFixed(1)}%`);
}, 30000);
```

### Usage Analytics Dashboard

```typescript
// Fetch analytics for last 30 days
const startDate = new Date();
startDate.setDate(startDate.getDate() - 30);

const response = await fetch(
  `/api/v1/spaces/SPACE_ID/usage-analytics?startDate=${startDate.toISOString()}`
);
const { data } = await response.json();

console.log(`Total Check-Ins: ${data.totalCheckIns}`);
console.log(`Average Duration: ${data.averageDuration} minutes`);
console.log(`Peak Hours:`, data.peakHours);
console.log(`Daily Usage:`, data.dailyUsage);
```

## Testing

Run the integration tests:

```bash
npm run test:integration -- checkIn.integration.test.ts
```

## Environment Variables

```env
# Business end hour for auto checkout (24-hour format)
BUSINESS_END_HOUR=18

# JWT secret for authentication
JWT_SECRET=your-secret-key
```

## Future Enhancements

- [ ] Real-time WebSocket notifications for occupancy changes
- [ ] Geofencing for automatic check-in/out
- [ ] Integration with physical door access systems
- [ ] Machine learning for usage pattern predictions
- [ ] Capacity alerts and notifications
- [ ] Multi-space check-in support
- [ ] Check-in reminders for confirmed bookings
