import dotenv from 'dotenv';
dotenv.config();
import express from 'express';
import cors from 'cors';
// eslint-disable-next-line @typescript-eslint/no-require-imports

import session from 'express-session';
import RedisStore from 'connect-redis';
import { connectDB, checkDBHealth, getDBInfo } from './config/db.js';
import { connectRedis, checkRedisHealth, getRedisClient } from './config/redis.js';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import authRoutes from './routes/authRoutes.js';
import { errorHandler, notFoundHandler } from './middlewares/errorMiddleware.js';
import { jobQueueService } from './services/jobQueueService.js';
import coworkingBookingRoutes from './routes/coworkingBookingRoutes.js';
import guestBookingRoutes from './routes/guestBookingRoutes.js';
import spaceRoutes from './routes/spaceRoutes.js';
import { generalApiRateLimiter } from './middlewares/rateLimiters';

import { v4 as uuidv4 } from 'uuid';
import mongoose from 'mongoose';

const app = express();
// Trust proxy to ensure correct client IPs when behind proxies/load balancers
// Set to 1 by default; adjust via TRUST_PROXY env if needed
app.set('trust proxy', process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) : 1);

// Request ID middleware for tracing
app.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
  req.headers['x-request-id'] = req.headers['x-request-id'] || uuidv4();
  res.setHeader('X-Request-ID', req.headers['x-request-id'] as string);
  next();
});

// Security middleware
app.use(helmet());
app.use(
  helmet.contentSecurityPolicy({
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://trusted.cdn.com'],
      styleSrc: ["'self'", 'https://trusted.cdn.com'],
      imgSrc: ["'self'", 'data:', 'https://trusted.cdn.com'],
      connectSrc: ["'self'", process.env.FRONTEND_URL || 'http://localhost:3000'],
    },
  }),
);
app.use(helmet.hsts({ maxAge: 31536000, includeSubDomains: true, preload: true }));

// CORS configuration
app.use(cookieParser());

// Session configuration with Redis store will be set up after Redis connects
// This is done in the startServer function to ensure Redis is connected first

// CORS configuration with environment variables
const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',') || [
  'http://localhost:3000',
  'http://localhost:5173',
];

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  }),
);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Global rate limiting
app.use(generalApiRateLimiter);

// API routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/bookings', guestBookingRoutes);
app.use('/api/v1/bookings', coworkingBookingRoutes);
app.use('/api/v1/spaces', spaceRoutes);

// Test DB connection route
import { User } from './models/userModel.js';
app.get('/api/v1/auth/test-db', async (_req, res) => {
  try {
    const user = await User.findOne({});
    res.json({ success: true, user });
  } catch (err) {
    const errorMessage = (err as Error).message;
    res.status(500).json({ success: false, error: errorMessage });
  }
});

// Health check endpoint
app.get('/', (_req: express.Request, res: express.Response) => {
  res.json({
    success: true,
    message: 'Nithub Space Management API is running',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    status: 'healthy',
  });
});

app.get('/health', async (_req: express.Request, res: express.Response) => {
  const dbHealth = checkDBHealth();
  const redisHealth = await checkRedisHealth();
  const dbInfo = getDBInfo();

  const healthStatus = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || '1.0.0',
    environment: process.env.NODE_ENV || 'development',
    database: {
      ...dbHealth,
      info: dbInfo,
    },
    redis: redisHealth,
    uptime: process.uptime(),
    memory: process.memoryUsage(),
  };

  const httpStatus = dbHealth.status === 'connected' ? 200 : 503;
  res.status(httpStatus).json(healthStatus);
});

if (process.env.NODE_ENV === 'test') {
  app.get('/__test/set-session', (req: express.Request, res: express.Response) => {
    if (req.query.key && req.query.value) {
      if (!req.session) {
        (req as any).session = {};
      }

      const key = req.query.key as string;
      const value = req.query.value as string;

      // Set the session value
      if (req.session) {
        (req.session as any)[key] = value;
      }

      res.status(200).json({ success: true, message: 'Session set' });
    } else {
      res.status(400).json({ success: false, message: 'Missing key or value query parameters' });
    }
  });
}

app.use(notFoundHandler);

app.use(errorHandler);

// Log all Mongoose connection events for debugging
mongoose.connection.on('connected', () => {
  console.log('Mongoose event: connected');
});
mongoose.connection.on('disconnected', () => {
  console.log('Mongoose event: disconnected');
});
mongoose.connection.on('reconnected', () => {
  console.log('Mongoose event: reconnected');
});
mongoose.connection.on('error', (err) => {
  console.error('Mongoose event: error', err);
});

export default app;

// Start the server and connect to DB/Redis only if the file is run directly
// ✅ FIXED: Connect to DB FIRST, then start server
if (process.env.NODE_ENV !== 'test') {
  const PORT = process.env.PORT || 3000;

  const startServer = async (): Promise<void> => {
    try {
      console.log('🚀 Starting Nithub Space Management Backend...');

      // FIRST: Connect to database and WAIT for completion
      console.log('🔄 Connecting to MongoDB...');
      await connectDB();  // ✅ WAIT for this to complete
      console.log('✅ MongoDB Connected Successfully');

      // SECOND: Connect to Redis and WAIT for completion
      console.log('🔄 Connecting to Redis...');
      await connectRedis();  // ✅ WAIT for this to complete
      console.log('✅ Redis Connected Successfully');

      // THIRD: Set up session middleware with Redis store
      const redisClient = getRedisClient();
      if (!redisClient) {
        throw new Error('Redis client not initialized after connection attempt');
      }

      app.use(
        session({
          store: new RedisStore({
            client: redisClient,
            prefix: 'sess:',
          }),
          secret: process.env.SESSION_SECRET || 'your-secret-key',
          resave: false,
          saveUninitialized: false,
          cookie: {
            secure: process.env.NODE_ENV === 'production',
            httpOnly: true,
            maxAge: 24 * 60 * 60 * 1000, // 24 hours
            sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
          },
        }),
      );

      // FOURTH: Start server ONLY after all middleware is configured
      app.listen(PORT, () => {
        console.log(`🌟 Server running on port ${PORT}`);
        console.log(`📍 Environment: ${process.env.NODE_ENV || 'development'}`);
        console.log('🎯 All services connected and ready!');
      });

    } catch (error) {
      console.error('❌ Failed to start server:', error);
      process.exit(1);
    }
  };


  // Start everything in the correct order
  startServer();

  
  // Initialize job queue for background tasks
  jobQueueService.initializeJobs();

}
