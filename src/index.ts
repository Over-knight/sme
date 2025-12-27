import dotenv from 'dotenv';
dotenv.config();
import express from 'express';
import cors from 'cors';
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
import { generalApiRateLimiter } from './middlewares/rateLimiters.js'; // Ensure .js extension
import { User } from './models/userModel.js';
import { v4 as uuidv4 } from 'uuid';
import mongoose from 'mongoose';

const app = express();
// Trust proxy to ensure correct client IPs when behind proxies/load balancers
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

app.use(cookieParser());

// CORS configuration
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

// Health check endpoint (Keep this global as it doesn't need auth/session)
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

// Log all Mongoose connection events for debugging
mongoose.connection.on('connected', () => {
  console.log('Mongoose event: connected');
});
mongoose.connection.on('error', (err) => {
  console.error('Mongoose event: error', err);
});

// START SERVER FUNCTION
if (process.env.NODE_ENV !== 'test') {
  const PORT = process.env.PORT || 3000;

  const startServer = async (): Promise<void> => {
    try {
      console.log('🚀 Starting Nithub Space Management Backend...');

      // 1. Connect to Database
      console.log('🔄 Connecting to MongoDB...');
      await connectDB();
      console.log('✅ MongoDB Connected Successfully');

      // 2. Connect to Redis
      console.log('🔄 Connecting to Redis...');
      await connectRedis();
      console.log('✅ Redis Connected Successfully');

      // 3. Setup Session Middleware (MUST BE BEFORE ROUTES)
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
          saveUninitialized: false, // Don't save empty sessions
          cookie: {
            secure: process.env.NODE_ENV === 'production', // true in prod
            httpOnly: true,
            maxAge: 24 * 60 * 60 * 1000, // 24 hours
            sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
          },
        })
      );

      // 4. Mount API Routes (MUST BE AFTER SESSION)
      app.use('/api/v1/auth', authRoutes);
      app.use('/api/v1/bookings', guestBookingRoutes);
      app.use('/api/v1/bookings', coworkingBookingRoutes);
      app.use('/api/v1/spaces', spaceRoutes);

      // Test DB connection route
      app.get('/api/v1/auth/test-db', async (_req, res) => {
        try {
          const user = await User.findOne({});
          res.json({ success: true, user });
        } catch (err) {
          const errorMessage = (err as Error).message;
          res.status(500).json({ success: false, error: errorMessage });
        }
      });

      // 5. Error Handling (Must be last)
      app.use(notFoundHandler);
      app.use(errorHandler);

      // 6. Start Listening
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

  startServer();
  
  // Initialize job queue for background tasks
  jobQueueService.initializeJobs();
}

export default app;