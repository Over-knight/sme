# NITHUB Space Management API Documentation

## Table of Contents
- [Overview](#overview)
- [Authentication](#authentication)
- [Rate Limiting](#rate-limiting)
- [Error Handling](#error-handling)
- [Authentication Endpoints](#authentication-endpoints)
- [Coworking Booking Endpoints](#coworking-booking-endpoints)
- [Guest Booking Endpoints](#guest-booking-endpoints)
- [Space Management Endpoints](#space-management-endpoints)
- [Health Check Endpoints](#health-check-endpoints)

## Overview

Base URL: `https://your-api-domain.com/api/v1`

All API responses follow a consistent structure:
```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": { /* response data */ }
}
```

For errors:
```json
{
  "success": false,
  "message": "Error description",
  "code": "ERROR_CODE"
}
```

## Authentication

Most endpoints require authentication via JWT Bearer token:
```
Authorization: Bearer <your-jwt-token>
```

Tokens are obtained through login endpoints and should be refreshed using the refresh token endpoint.

## Rate Limiting

Rate limits are applied per IP address:
- **Login attempts**: 5 per 15 minutes
- **Registration**: 3 per hour  
- **Password reset**: 3 per hour
- **General API**: 1000 per hour
- **Guest booking**: 10 per hour

Rate limit headers are included in responses:
- `X-RateLimit-Limit`: Maximum requests allowed
- `X-RateLimit-Remaining`: Remaining requests in window
- `X-RateLimit-Reset`: Time when rate limit resets

## Error Handling

Common HTTP status codes:
- `200`: Success
- `201`: Created
- `400`: Bad Request - Invalid input
- `401`: Unauthorized - Authentication required
- `403`: Forbidden - Insufficient permissions
- `404`: Not Found
- `429`: Too Many Requests - Rate limit exceeded
- `500`: Internal Server Error

---

## Authentication Endpoints

Base path: `/api/v1/auth`

### Register User
Create a new user account.

**POST** `/register`

**Request Body:**
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "SecurePassword123!"
}
```

**Response (201):**
```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "user": {
      "id": "64f123...",
      "name": "John Doe",
      "email": "john@example.com",
      "isVerified": false,
      "role": "user"
    }
  }
}
```

### Login User
Authenticate user and receive JWT tokens.

**POST** `/login`

**Request Body:**
```json
{
  "email": "john@example.com",
  "password": "SecurePassword123!"
}
```

**Response (200):**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {
      "id": "64f123...",
      "name": "John Doe",
      "email": "john@example.com",
      "role": "user"
    },
    "accessToken": "eyJhbGciOiJIUzI1NiIs...",
    "refreshToken": "eyJhbGciOiJIUzI1NiIs..."
  }
}
```

### Logout User
Logout from current session.

**POST** `/logout`

**Headers:** `Authorization: Bearer <token>`

**Request Body:**
```json
{
  "refreshToken": "eyJhbGci..."
}
```

**Response (200):**
```json
{
  "success": true,
  "message": "Logged out successfully"
}
```

### Logout All Sessions
Logout from all sessions.

**POST** `/logout-all`

**Headers:** `Authorization: Bearer <token>`

**Response (200):**
```json
{
  "success": true,
  "message": "Logged out from all sessions"
}
```

### Refresh Token
Get new access token using refresh token.

**POST** `/refresh-token`

**Request Body:**
```json
{
  "refreshToken": "eyJhbGci..."
}
```

**Response (200):**
```json
{
  "success": true,
  "message": "Token refreshed successfully",
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIs...",
    "refreshToken": "eyJhbGciOiJIUzI1NiIs..."
  }
}
```

### Google OAuth
---

### Email verification

See `documentation/EMAIL_VERIFICATION.md` for details on the verify-email and resend-verification endpoints (paths: `/verify-email`, `/resend-verification` under the auth router).

Initiate Google OAuth flow.

**GET** `/google`

Redirects to Google OAuth consent screen.

### Google OAuth Callback
Handle Google OAuth callback.

**GET** `/google/callback`

**Query Parameters:**
- `code`: OAuth authorization code
- `state`: OAuth state parameter

Returns JWT tokens on successful authentication.

### Forgot Password
Request password reset.

**POST** `/forgot-password`

**Request Body:**
```json
{
  "email": "john@example.com"
}
```

**Response (200):**
```json
{
  "success": true,
  "message": "Password reset email sent"
}
```

### Reset Password
Reset password using token.

**POST** `/reset-password`

**Request Body:**
```json
{
  "token": "reset-token-here",
  "newPassword": "NewSecurePassword123!"
}
```

**Response (200):**
```json
{
  "success": true,
  "message": "Password reset successful"
}
```

### Get Current User
Get current authenticated user profile.

**GET** `/me`

**Headers:** `Authorization: Bearer <token>`

**Response (200):**
```json
{
  "success": true,
  "message": "User profile retrieved",
  "data": {
    "user": {
      "id": "64f123...",
      "name": "John Doe",
      "email": "john@example.com",
      "role": "user",
      "isVerified": true,
      "twoFactorEnabled": false,
      "createdAt": "2023-09-01T10:00:00.000Z"
    }
  }
}
```

### Get User Profile
Get user profile by ID.

**GET** `/:id`

**Headers:** `Authorization: Bearer <token>`

**Parameters:**
- `id` (path): User ID

**Response (200):**
```json
{
  "success": true,
  "message": "User profile retrieved",
  "data": {
    "user": {
      "id": "64f123...",
      "name": "John Doe",
      "email": "john@example.com",
      "role": "user"
    }
  }
}
```

### Update User Profile
Update user profile.

**PUT** `/:id`

**Headers:** `Authorization: Bearer <token>`

**Parameters:**
- `id` (path): User ID

**Request Body:**
```json
{
  "name": "John Updated Doe",
  "email": "john.updated@example.com"
}
```

**Response (200):**
```json
{
  "success": true,
  "message": "Profile updated successfully",
  "data": {
    "user": {
      "id": "64f123...",
      "name": "John Updated Doe",
      "email": "john.updated@example.com",
      "role": "user"
    }
  }
}
```

### Get Users by Role (Admin Only)
Get users filtered by role.

**GET** `/role/:role`

**Headers:** `Authorization: Bearer <token>` (Admin/Super Admin required)

**Parameters:**
- `role` (path): User role (user, admin, super_admin)

**Response (200):**
```json
{
  "success": true,
  "message": "Users retrieved successfully",
  "data": {
    "users": [
      {
        "id": "64f123...",
        "name": "John Doe",
        "email": "john@example.com",
        "role": "user"
      }
    ]
  }
}
```

### Deactivate User (Admin Only)
Soft delete a user account.

**DELETE** `/:id`

**Headers:** `Authorization: Bearer <token>` (Admin/Super Admin required)

**Parameters:**
- `id` (path): User ID

**Response (200):**
```json
{
  "success": true,
  "message": "User deactivated successfully"
}
```

### Reactivate User (Admin Only)
Reactivate a deactivated user account.

**PATCH** `/:id/reactivate`

**Headers:** `Authorization: Bearer <token>` (Admin/Super Admin required)

**Parameters:**
- `id` (path): User ID

**Response (200):**
```json
{
  "success": true,
  "message": "User reactivated successfully"
}
```

### Get All Users (Admin Only)
Get paginated list of all users.

**GET** `/`

**Headers:** `Authorization: Bearer <token>` (Admin/Super Admin required)

**Query Parameters:**
- `page` (optional): Page number (default: 1)
- `limit` (optional): Items per page, max 50 (default: 10)
- `role` (optional): Filter by role
- `search` (optional): Search in name and email

**Response (200):**
```json
{
  "success": true,
  "message": "Users retrieved successfully",
  "data": {
    "users": [
      {
        "id": "64f123...",
        "name": "John Doe",
        "email": "john@example.com",
        "role": "user"
      }
    ],
    "pagination": {
      "currentPage": 1,
      "totalPages": 5,
      "totalItems": 50,
      "itemsPerPage": 10
    }
  }
}
```

---

## Coworking Booking Endpoints

Base path: `/api/v1/bookings`

All coworking booking endpoints require authentication.

### Create Coworking Booking
Create a new coworking space booking.

**POST** `/coworking`

**Headers:** `Authorization: Bearer <token>`

**Request Body:**
```json
{
  "bookingType": "day_pass",
  "date": "2023-09-15T00:00:00.000Z",
  "useCredits": false,
  "paymentIntentId": "pi_1234567890"
}
```

For monthly bookings:
```json
{
  "bookingType": "monthly",
  "month": 9,
  "year": 2023,
  "useCredits": true
}
```

**Response (201):**
```json
{
  "success": true,
  "message": "Booking created successfully",
  "data": {
    "booking": {
      "id": "64f456...",
      "user": "64f123...",
      "bookingType": "day_pass",
      "bookingDate": "2023-09-15T00:00:00.000Z",
      "status": "confirmed",
      "creditsUsed": 0,
      "createdAt": "2023-09-01T10:00:00.000Z"
    }
  }
}
```

### Get My Bookings
Get current user's bookings with pagination and filtering.

**GET** `/my-bookings`

**Headers:** `Authorization: Bearer <token>`

**Query Parameters:**
- `page` (optional): Page number (default: 1)
- `limit` (optional): Items per page (default: 10)
- `status` (optional): Filter by status (pending, confirmed, cancelled, active, completed)
- `bookingType` (optional): Filter by type (day_pass, monthly)

**Response (200):**
```json
{
  "success": true,
  "message": "Bookings retrieved successfully",
  "data": {
    "bookings": [
      {
        "id": "64f456...",
        "bookingType": "day_pass",
        "bookingDate": "2023-09-15T00:00:00.000Z",
        "status": "confirmed",
        "creditsUsed": 0,
        "createdAt": "2023-09-01T10:00:00.000Z"
      }
    ],
    "pagination": {
      "currentPage": 1,
      "totalPages": 3,
      "totalItems": 25,
      "itemsPerPage": 10
    }
  }
}
```

### Cancel Booking
Cancel an existing booking.

**PATCH** `/:id/cancel`

**Headers:** `Authorization: Bearer <token>`

**Parameters:**
- `id` (path): Booking ID

**Request Body:**
```json
{
  "cancellationReason": "Schedule conflict"
}
```

**Response (200):**
```json
{
  "success": true,
  "message": "Booking cancelled successfully",
  "data": {
    "booking": {
      "id": "64f456...",
      "status": "cancelled",
      "cancellationReason": "Schedule conflict",
      "cancelledAt": "2023-09-01T15:00:00.000Z"
    }
  }
}
```

### Get Booking Statistics
Get user's booking statistics.

**GET** `/stats`

**Headers:** `Authorization: Bearer <token>`

**Response (200):**
```json
{
  "success": true,
  "message": "Booking statistics retrieved successfully",
  "data": {
    "stats": {
      "totalBookings": 15,
      "activeBookings": 2,
      "completedBookings": 10,
      "cancelledBookings": 3,
      "currentMonthBookings": 5,
      "creditsUsed": 25,
      "monthlyBookings": 2,
      "dayPassBookings": 13
    }
  }
}
```

### Get User Credits
Get user's credit balance and transaction history.

**GET** `/credits`

**Headers:** `Authorization: Bearer <token>`

**Response (200):**
```json
{
  "success": true,
  "message": "User credits retrieved successfully",
  "data": {
    "credits": {
      "balance": 50,
      "transactions": [
        {
          "type": "earned",
          "amount": 10,
          "description": "Monthly subscription bonus",
          "date": "2023-09-01T10:00:00.000Z"
        },
        {
          "type": "used",
          "amount": 5,
          "description": "Day pass booking",
          "date": "2023-09-05T14:00:00.000Z"
        }
      ]
    }
  }
}
```

### Get Booking Cost
Get cost information for different booking types.

**GET** `/cost`

**Query Parameters:**
- `bookingType` (optional): Type to get cost for (day_pass, monthly)

**Response (200):**
```json
{
  "success": true,
  "message": "Booking cost information retrieved",
  "data": {
    "costs": {
      "day_pass": {
        "price": 25,
        "credits": 5,
        "currency": "NGN"
      },
      "monthly": {
        "price": 500,
        "credits": 100,
        "currency": "NGN"
      }
    }
  }
}
```

---

## Guest Booking Endpoints

Base path: `/api/v1/bookings`

Guest booking endpoints do not require authentication but are rate-limited.

### Initialize Guest Booking
Initialize a guest booking session for event spaces.

**POST** `/events/initialize`

**Request Body:**
```json
{
  "spaceId": "64f789...",
  "guestInfo": {
    "name": "Jane Smith",
    "email": "jane@example.com",
    "phone": "+1234567890"
  },
  "bookingDetails": {
    "startTime": "2023-09-15T14:00:00.000Z",
    "endTime": "2023-09-15T18:00:00.000Z"
  }
}
```

**Response (201):**
```json
{
  "success": true,
  "message": "Booking session initialized successfully",
  "data": {
    "session": {
      "sessionId": "sess_abc123...",
      "spaceId": "64f789...",
      "totalCost": 300,
      "expiresAt": "2023-09-01T11:00:00.000Z",
      "status": "initialized"
    }
  }
}
```

### Confirm Guest Booking
Confirm guest booking after payment processing.

**POST** `/events/confirm`

**Request Body:**
```json
{
  "sessionId": "sess_abc123...",
  "paymentIntentId": "pi_1234567890",
  "idempotencyKey": "idem_key_123"
}
```

**Response (200):**
```json
{
  "success": true,
  "message": "Booking confirmed successfully",
  "data": {
    "booking": {
      "id": "64f999...",
      "sessionId": "sess_abc123...",
      "status": "confirmed",
      "confirmationCode": "CONF123456",
      "receiptUrl": "https://receipts.example.com/64f999..."
    }
  }
}
```

### Get Booking Session
Get details of a booking session.

**GET** `/events/session/:sessionId`

**Parameters:**
- `sessionId` (path): Session ID

**Response (200):**
```json
{
  "success": true,
  "message": "Session details retrieved successfully",
  "data": {
    "session": {
      "sessionId": "sess_abc123...",
      "spaceId": "64f789...",
      "guestInfo": {
        "name": "Jane Smith",
        "email": "jane@example.com",
        "phone": "+1234567890"
      },
      "bookingDetails": {
        "startTime": "2023-09-15T14:00:00.000Z",
        "endTime": "2023-09-15T18:00:00.000Z",
        "totalCost": 300
      },
      "status": "payment_pending",
      "expiresAt": "2023-09-01T11:00:00.000Z"
    }
  }
}
```

### Cancel Booking Session
Cancel a guest booking session.

**DELETE** `/events/session/:sessionId`

**Parameters:**
- `sessionId` (path): Session ID

**Response (200):**
```json
{
  "success": true,
  "message": "Booking session cancelled successfully"
}
```

---

## Space Management Endpoints

Base path: `/api/v1/spaces`

### Get Event Space Availability
Check availability of event spaces for guest bookings.

**GET** `/events/availability`

**Query Parameters:**
- `startTime` (required): Start time (ISO 8601 format)
- `endTime` (required): End time (ISO 8601 format)
- `capacity` (optional): Minimum capacity required
- `features` (optional): Comma-separated list of required features

**Response (200):**
```json
{
  "success": true,
  "message": "Available spaces retrieved successfully",
  "data": {
    "availableSpaces": [
      {
        "id": "64f789...",
        "name": "Conference Hall A",
        "type": "event",
        "capacity": 50,
        "hourly_rate": 100,
        "daily_rate": 800,
        "features": ["Projector", "Sound System", "WiFi"],
        "status": "available"
      }
    ],
    "searchCriteria": {
      "startTime": "2023-09-15T14:00:00.000Z",
      "endTime": "2023-09-15T18:00:00.000Z",
      "capacity": null,
      "features": []
    }
  }
}
```

---

## Health Check Endpoints

### Basic Health Check
Basic API health check.

**GET** `/`

**Response (200):**
```json
{
  "success": true,
  "message": "Nithub Space Management API is running",
  "version": "1.0.0",
  "timestamp": "2023-09-01T10:00:00.000Z",
  "status": "healthy"
}
```

### Comprehensive Health Check
Comprehensive health check including database and Redis status.

**GET** `/health`

**Response (200):**
```json
{
  "status": "healthy",
  "timestamp": "2023-09-01T10:00:00.000Z",
  "version": "1.0.0",
  "environment": "production",
  "database": {
    "status": "connected",
    "info": {
      "name": "space_management",
      "host": "cluster0.mongodb.net",
      "readyState": 1
    }
  },
  "redis": {
    "status": "connected",
    "uptime": 86400
  },
  "uptime": 3600,
  "memory": {
    "rss": 67108864,
    "heapTotal": 29360128,
    "heapUsed": 20971520,
    "external": 1024
  }
}
```

---

## Common Response Codes and Error Messages

### Authentication Errors
- `401 UNAUTHORIZED`: "Authentication required"
- `401 INVALID_TOKEN`: "Invalid or expired token"
- `401 TOKEN_EXPIRED`: "Access token has expired"

### Authorization Errors
- `403 FORBIDDEN`: "Insufficient permissions"
- `403 ADMIN_REQUIRED`: "Admin access required"

### Validation Errors
- `400 VALIDATION_ERROR`: "Invalid input data"
- `400 INVALID_EMAIL`: "Invalid email format"
- `400 WEAK_PASSWORD`: "Password does not meet requirements"

### Rate Limiting Errors
- `429 RATE_LIMIT_EXCEEDED`: "Too many requests, please try again later"

### Resource Errors
- `404 USER_NOT_FOUND`: "User not found"
- `404 BOOKING_NOT_FOUND`: "Booking not found"
- `404 SESSION_NOT_FOUND`: "Booking session not found"

### Business Logic Errors
- `409 BOOKING_CONFLICT`: "Space is not available for selected time"
- `409 EMAIL_EXISTS`: "Email address already registered"
- `400 INSUFFICIENT_CREDITS`: "Not enough credits for this booking"
- `400 SESSION_EXPIRED`: "Booking session has expired"

---

## SDKs and Examples

### JavaScript/Node.js Example
```javascript
const apiClient = axios.create({
  baseURL: 'https://your-api-domain.com/api/v1',
  headers: {
    'Content-Type': 'application/json'
  }
});

// Login
const loginResponse = await apiClient.post('/auth/login', {
  email: 'user@example.com',
  password: 'password123'
});

const { accessToken } = loginResponse.data.data;

// Set auth header for subsequent requests
apiClient.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`;

// Create booking
const bookingResponse = await apiClient.post('/bookings/coworking', {
  bookingType: 'day_pass',
  date: '2023-09-15T00:00:00.000Z'
});
```

### cURL Examples
```bash
# Login
curl -X POST https://your-api-domain.com/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","password":"password123"}'

# Create booking (replace TOKEN with actual token)
curl -X POST https://your-api-domain.com/api/v1/bookings/coworking \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer TOKEN" \
  -d '{"bookingType":"day_pass","date":"2023-09-15T00:00:00.000Z"}'

# Get available spaces
curl -X GET "https://your-api-domain.com/api/v1/spaces/events/availability?startTime=2023-09-15T14:00:00.000Z&endTime=2023-09-15T18:00:00.000Z"
```