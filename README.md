# Space Management Backend

This repository contains the Node.js + TypeScript backend for the NITHUB Space Management application. It provides APIs for user authentication, space booking, and administrative operations.

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Available Scripts](#available-scripts)
- [Configuration & Environment Variables](#configuration--environment-variables)
- [Testing](#testing)
- [CI/CD](#cicd)
- [Contributing](#contributing)
- [License](#license)

---

## Features

- User registration, login, and JWT-based authentication
- Email verification, password reset, and 2FA support
- **Space Management:** Create and manage coworking spaces, boardrooms, and event venues
- **Booking System:** Reserve spaces with conflict detection and overlap prevention
- **Booking Status Management:** Track bookings from pending to completed
- **Search & Filtering:** Find spaces by type, capacity, amenities, and availability
- RESTful endpoints for managing spaces and bookings
- Role-based access control for admin operations

---

## Database Models

### Space Model

- **Types:** Coworking, Boardroom, Event spaces
- **Fields:** Name, capacity, hourly_rate, daily_rate, monthly_rate, features, status, deletedAt
- **Features:** Full-text search, performance-optimized indexes, soft delete support

### Booking Model

- **Features:** Overlap prevention, flexible contact info, status tracking
- **Validation:** Future dates, logical time sequences, cost validation
- **Relationships:** Links to spaces and users (optional for events)

### User Model

- **Authentication:** JWT, 2FA, OAuth support
- **Verification:** Email verification, password reset
- **Security:** Bcrypt password hashing

### Coworking Booking Model

- **Features:** Day pass and monthly booking types, credit system integration
- **Status Tracking:** Pending, confirmed, cancelled, active, completed states
- **Payment Integration:** Payment intent tracking, recurring booking support

### Guest Booking Session Model

- **Features:** Session-based booking for guest users, temporary data storage
- **Security:** Session expiration, unique session IDs, secure guest info handling
- **Integration:** Payment intent tracking, booking confirmation workflow

### Check-In Model

- **Features:** Track user check-ins and check-outs for bookings
- **Relationships:** Links to bookings and users
- **Timestamps:** Automatic check-in time tracking

### Space Block Model

- **Features:** Temporary space blocking for maintenance or special events
- **Scheduling:** Time-based blocking with start/end times
- **Management:** Admin-controlled space availability override

---

## Tech Stack

- **Runtime:** Node.js 18
- **Language:** TypeScript
- **Framework:** Express
- **Database:** MongoDB with Mongoose ODM
- **Authentication:** JWT, bcrypt
- **Testing:** Jest with MongoDB Memory Server
- **Linting & Formatting:** ESLint, Prettier
- **CI/CD:** GitHub Actions

---

## Getting Started

### Prerequisites

- Node.js v18+
- npm v9+
- MongoDB
- Git

### Generate Random Password/Secrets

You can generate secure secrets for your environment variables using the `openssl` command or the provided `generate-secrets.js` script.

#### Option 1: Using `openssl`

Run the following command to generate a secure random string:

```bash
openssl rand -base64 32
```

#### Option 2: Using the `generate-secrets.js` Script

We’ve included a script to generate all required secrets at once.

1. Run the script:

   ```bash
   node generate-secrets.js
   ```

2. The script will output something like this:

   ```plaintext
   🔐 Generated secure secrets for your environment variables:

   JWT_SECRET=generated-secret-1
   JWT_REFRESH_SECRET=generated-secret-2
   COOKIE_SECRET=generated-secret-3
   SESSION_SECRET=generated-secret-4

   📋 Copy these values to your environment variables.
   🚨 Keep these secrets secure and never commit them to version control!
   ```

3. Copy the generated secrets into your `.env` or `.env.production.template` file.

### Installation

1. **Clone the repo**

   ```bash
   git clone https://github.com/nithubunilag/space-management-be.git
   cd space-management-be
   ```

2. **Install dependencies**

   ```bash
   npm install
   ```

3. **Set up environment variables**
   Copy `.env.example` to `.env` and fill in:

   ```env
   MONGO_URI=mongodb://localhost:27017/space_management
   # OR for MongoDB Atlas:
   # DATABASE_URL=mongodb+srv://username:password@cluster.mongodb.net/space_management
   JWT_SECRET=your_jwt_secret
   JWT_REFRESH_SECRET=your_refresh_secret
   ```

4. **Set up database indexes (production)**

   ```bash
   npm run migrate:indexes
   ```

5. **Seed the database with sample data**

   ```bash
   # Seed all data (users, spaces, bookings, check-ins, space blocks)
   npm run seed:all

   # Or seed individually
   npm run seed:user
   ```

6. **Start the server**
   ```bash
   npm run dev
   ```

The API will be available at http://localhost:4000 (or the configured configured port).

## Available Scripts

| Command                   | Description                        |
| ------------------------- | ---------------------------------- |
| `npm run dev`             | Start dev server with hot reload   |
| `npm run build`           | Compile TypeScript to JavaScript   |
| `npm run start`           | Run compiled code from dist/       |
| `npm run lint`            | Run ESLint on src/                 |
| `npm run format`          | Auto-format code with Prettier     |
| `npm run seed:all`        | Seed database with all sample data |
| `npm run seed:user`       | Seed sample user data              |
| `npm run migrate:indexes` | Create database indexes            |
| `npm run test`            | Run integration tests              |
| `npm run test:unit`       | Run unit tests                     |
| `npm run test:integration`| Run integration tests              |
| `npm run test:e2e`        | Run end-to-end tests               |
| `npm run test:coverage`   | Run tests with coverage report     |
| `npm run test:watch`      | Run tests in watch mode            |
| `npm run test:ci`         | Run tests in CI environment        |
| `npm run test:summary`    | Generate test summary report       |
| `npm run test:migrate`    | Migrate test files                 |

## Configuration & Environment Variables

Store sensitive settings in `.env`:

```env
# Database
DATABASE_URL=

# JWT
JWT_SECRET=

# Email (for notifications)
SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASS=
```

Ensure you never commit `.env` to Git.

## Testing

```bash
npm test
```

Uses Jest to run unit and integration tests.
Coverage reports output to the `coverage/` directory.

## CI/CD

This project uses GitHub Actions (`.github/workflows/ci.yml`) to:

- Lint code (`npm run lint`)
- Build with TypeScript (`npm run build`)
- Run tests (`npm test`)
- Deploy to staging/production (see deploy workflow)

All PRs to dev require passing checks and at least one approval before merge.

## Contributing

Please see `CONTRIBUTING.md` for guidelines on reporting issues, submitting changes, and our branching & commit conventions.
