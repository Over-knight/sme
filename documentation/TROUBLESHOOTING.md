# Troubleshooting Guide

## Table of Contents
- [Quick Diagnostics](#quick-diagnostics)
- [Common Issues](#common-issues)
- [Database Issues](#database-issues)
- [Authentication Problems](#authentication-problems)
- [Rate Limiting Issues](#rate-limiting-issues)
- [Performance Problems](#performance-problems)
- [Deployment Issues](#deployment-issues)
- [Testing Problems](#testing-problems)
- [Development Environment](#development-environment)
- [Logging and Monitoring](#logging-and-monitoring)
- [Emergency Procedures](#emergency-procedures)

## Quick Diagnostics

### Health Check Commands
```bash
# Basic API health check
curl http://localhost:4000/
curl http://localhost:4000/health

# Check if application is running
pm2 status
ps aux | grep node

# Check port availability
netstat -tulpn | grep :4000
lsof -i :4000

# Check logs quickly
pm2 logs space-management-api --lines 50
tail -f /var/log/app.log
```

### Environment Check
```bash
# Verify environment variables
echo $NODE_ENV
echo $PORT
echo $DATABASE_URL | head -c 20  # Don't expose full URL
echo $JWT_SECRET | wc -c         # Should be > 32 characters

# Check Node.js and npm versions
node --version  # Should be >= 18.0.0
npm --version   # Should be >= 9.0.0

# Check dependencies
npm ls | grep -E "(WARN|ERR)"
npm audit
```

### Database Connectivity Check
```bash
# MongoDB connection test
mongosh "$DATABASE_URL" --eval "db.runCommand({ping: 1})"

# Redis connection test
redis-cli -u "$REDIS_URL" ping
```

## Common Issues

### 1. Application Won't Start

**Symptoms:**
- Application crashes immediately
- Port already in use error
- Module not found errors

**Diagnosis:**
```bash
# Check if port is already in use
lsof -i :4000

# Check for missing dependencies
npm list --depth=0 2>/dev/null | grep UNMET

# Check for syntax errors
npm run lint
npm run build
```

**Solutions:**
```bash
# Kill process using port
kill -9 $(lsof -t -i:4000)

# Reinstall dependencies
rm -rf node_modules package-lock.json
npm install

# Fix TypeScript compilation issues
npm run build

# Use different port
export PORT=4001
npm run dev
```

### 2. 500 Internal Server Error

**Symptoms:**
- API returns 500 status code
- Generic error messages

**Diagnosis:**
```bash
# Check application logs
pm2 logs space-management-api --lines 100

# Check for uncaught exceptions
grep -i "uncaught\|unhandled" /var/log/app.log

# Test with curl for detailed error
curl -v http://localhost:4000/api/v1/auth/login
```

**Solutions:**
```typescript
// Add better error handling
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('Error details:', {
    message: err.message,
    stack: err.stack,
    url: req.url,
    method: req.method,
    body: req.body
  });
  
  res.status(500).json({
    success: false,
    message: process.env.NODE_ENV === 'development' ? err.message : 'Internal server error'
  });
});
```

### 3. CORS Errors

**Symptoms:**
- Browser console shows CORS errors
- Frontend cannot access API
- Preflight requests failing

**Diagnosis:**
```bash
# Test CORS headers
curl -H "Origin: http://localhost:3000" \
     -H "Access-Control-Request-Method: POST" \
     -H "Access-Control-Request-Headers: Content-Type" \
     -X OPTIONS \
     http://localhost:4000/api/v1/auth/login
```

**Solutions:**
```typescript
// Update CORS configuration
const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',') || [
  'http://localhost:3000',
  'http://localhost:5173',
  'https://yourdomain.com'
];

app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (mobile apps, Postman, etc.)
    if (!origin) return callback(null, true);
    
    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));
```

## Database Issues

### 1. MongoDB Connection Failed

**Symptoms:**
- "MongooseServerSelectionError"
- Connection timeout errors
- Authentication failures

**Diagnosis:**
```bash
# Test direct MongoDB connection
mongosh "$DATABASE_URL"

# Check network connectivity
ping cluster0.mongodb.net

# Verify connection string format
echo $DATABASE_URL | grep -o "mongodb+srv://[^@]*@[^/]*"
```

**Solutions:**
```bash
# Fix common connection string issues
# Correct format: mongodb+srv://username:password@cluster.mongodb.net/database

# URL encode special characters in password
node -e "console.log(encodeURIComponent('password@with#special'))"

# Check IP whitelist in MongoDB Atlas
# Add current IP: 0.0.0.0/0 (for development only)

# Verify database user permissions
# User should have readWrite role on the database
```

### 2. Database Operation Timeout

**Symptoms:**
- Queries taking too long
- Connection pool exhausted
- Application becomes unresponsive

**Diagnosis:**
```bash
# Check database performance
mongosh "$DATABASE_URL" --eval "
  db.runCommand({serverStatus: 1}).connections;
  db.runCommand({currentOp: true});
"

# Check for missing indexes
mongosh "$DATABASE_URL" --eval "
  db.spaces.getIndexes();
  db.bookings.getIndexes();
"
```

**Solutions:**
```bash
# Create missing indexes
npm run migrate:indexes

# Optimize queries
mongosh "$DATABASE_URL" --eval "
  db.setProfilingLevel(2, {slowms: 100});
  db.system.profile.find().sort({ts: -1}).limit(5);
"

# Increase connection pool size
# Add to MongoDB connection options: maxPoolSize=50
```

### 3. Data Consistency Issues

**Symptoms:**
- Duplicate records
- Referential integrity violations
- Inconsistent data states

**Diagnosis:**
```bash
# Check for duplicate emails
mongosh "$DATABASE_URL" --eval "
  db.users.aggregate([
    {\$group: {_id: '\$email', count: {\$sum: 1}}},
    {\$match: {count: {\$gt: 1}}}
  ]);
"

# Check for orphaned records
mongosh "$DATABASE_URL" --eval "
  db.bookings.find({spaceId: {\$nin: db.spaces.distinct('_id')}});
"
```

**Solutions:**
```bash
# Clean up duplicate records
mongosh "$DATABASE_URL" --eval "
  db.users.aggregate([
    {\$group: {_id: '\$email', ids: {\$push: '\$_id'}, count: {\$sum: 1}}},
    {\$match: {count: {\$gt: 1}}}
  ]).forEach(function(doc) {
    doc.ids.shift(); // Keep first record
    db.users.remove({_id: {\$in: doc.ids}});
  });
"

# Add validation rules
# Update Mongoose schemas with proper validation
```

## Authentication Problems

### 1. JWT Token Issues

**Symptoms:**
- "Invalid token" errors
- Tokens expiring immediately
- Unable to authenticate requests

**Diagnosis:**
```bash
# Decode JWT token (without verification)
echo "eyJhbGci..." | cut -d. -f2 | base64 -d | jq .

# Verify JWT secret is set
echo $JWT_SECRET | wc -c  # Should be > 32

# Test token generation
node -e "
const jwt = require('jsonwebtoken');
const token = jwt.sign({userId: 'test'}, process.env.JWT_SECRET, {expiresIn: '1h'});
console.log('Generated token:', token);
const decoded = jwt.verify(token, process.env.JWT_SECRET);
console.log('Decoded token:', decoded);
"
```

**Solutions:**
```typescript
// Fix token expiry issues
const JWT_OPTIONS = {
  expiresIn: '15m',  // Increase if needed
  issuer: 'your-api',
  audience: 'your-app'
};

// Add token refresh endpoint
app.post('/api/v1/auth/refresh-token', async (req, res) => {
  try {
    const { refreshToken } = req.body;
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    
    const newAccessToken = jwt.sign(
      { userId: decoded.userId },
      process.env.JWT_SECRET,
      JWT_OPTIONS
    );
    
    res.json({ accessToken: newAccessToken });
  } catch (error) {
    res.status(401).json({ message: 'Invalid refresh token' });
  }
});
```

### 2. Session Problems

**Symptoms:**
- Sessions not persisting
- Users logged out unexpectedly
- Session data lost

**Diagnosis:**
```bash
# Check Redis session store
redis-cli
> KEYS sess:*
> GET "sess:session-id-here"
> TTL "sess:session-id-here"

# Check session configuration
curl -I http://localhost:4000/api/v1/auth/login
# Look for Set-Cookie header
```

**Solutions:**
```typescript
// Fix session configuration
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  rolling: true,  // Reset expiry on activity
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000,  // 24 hours
    sameSite: 'lax'  // Less strict than 'strict'
  },
  store: new RedisStore({
    client: redis,
    ttl: 86400,  // 24 hours in seconds
    disableTouch: false
  })
}));
```

### 3. Password Authentication

**Symptoms:**
- Valid passwords rejected
- Hashing inconsistencies
- Login always fails

**Diagnosis:**
```bash
# Test password hashing
node -e "
const bcrypt = require('bcryptjs');
const password = 'TestPassword123!';
const hash = bcrypt.hashSync(password, 12);
console.log('Hash:', hash);
console.log('Verify:', bcrypt.compareSync(password, hash));
"
```

**Solutions:**
```typescript
// Ensure consistent hashing
const hashPassword = async (password: string): Promise<string> => {
  const saltRounds = 12;
  return await bcrypt.hash(password, saltRounds);
};

const verifyPassword = async (password: string, hash: string): Promise<boolean> => {
  return await bcrypt.compare(password, hash);
};

// Check for timing attacks
const login = async (email: string, password: string) => {
  const user = await User.findOne({ email }).select('+passwordHash');
  
  // Always perform hash comparison even if user not found
  const hash = user?.passwordHash || '$2b$12$dummy.hash.to.prevent.timing.attacks';
  const isValid = await bcrypt.compare(password, hash);
  
  if (!user || !isValid) {
    throw new Error('Invalid credentials');
  }
  
  return user;
};
```

## Rate Limiting Issues

### 1. Legitimate Users Being Rate Limited

**Symptoms:**
- Users can't log in after few attempts
- API returns 429 status code
- Rate limits too aggressive

**Diagnosis:**
```bash
# Check rate limit data in Redis
redis-cli
> KEYS rl:*
> GET rl:login:192.168.1.100
> TTL rl:login:192.168.1.100

# Check rate limit headers
curl -I http://localhost:4000/api/v1/auth/login
```

**Solutions:**
```typescript
// Implement user-based rate limiting
const intelligentRateLimit = rateLimit({
  keyGenerator: (req) => {
    // Use user ID if authenticated, otherwise IP
    return req.user?.id || req.ip;
  },
  max: (req) => {
    // Higher limits for authenticated users
    return req.user ? 100 : 10;
  }
});

// Add rate limit bypass for admins
const adminBypassRateLimit = (req: Request, res: Response, next: NextFunction) => {
  if (req.user?.role === 'admin' || req.user?.role === 'super_admin') {
    return next();
  }
  return rateLimitMiddleware(req, res, next);
};
```

### 2. Rate Limit Not Working

**Symptoms:**
- No rate limiting applied
- Redis connection issues
- Rate limit headers missing

**Diagnosis:**
```bash
# Test Redis connection
redis-cli -u "$REDIS_URL" ping

# Check rate limit middleware order
# Should be before routes
```

**Solutions:**
```typescript
// Ensure proper middleware order
app.use(helmet());
app.use(cors());
app.use(express.json());

// Rate limiting BEFORE routes
app.use('/api/v1/auth/login', loginRateLimiter);
app.use('/api/v1/auth/register', registerRateLimiter);

// Routes AFTER rate limiting
app.use('/api/v1/auth', authRoutes);
```

## Performance Problems

### 1. Slow API Responses

**Symptoms:**
- High response times
- Database queries taking long
- Memory usage high

**Diagnosis:**
```bash
# Monitor API performance
curl -w "@curl-format.txt" -o /dev/null -s "http://localhost:4000/api/v1/auth/me"

# curl-format.txt content:
#     time_namelookup:  %{time_namelookup}\n
#        time_connect:  %{time_connect}\n
#     time_appconnect:  %{time_appconnect}\n
#    time_pretransfer:  %{time_pretransfer}\n
#       time_redirect:  %{time_redirect}\n
#  time_starttransfer:  %{time_starttransfer}\n
#                     ----------\n
#          time_total:  %{time_total}\n

# Check database query performance
mongosh "$DATABASE_URL" --eval "
  db.setProfilingLevel(2, {slowms: 100});
  // Run some operations
  db.system.profile.find().sort({ts: -1}).limit(5);
"

# Monitor memory usage
pm2 monit
```

**Solutions:**
```typescript
// Add request timing middleware
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    if (duration > 1000) {  // Log slow requests
      console.warn(`Slow request: ${req.method} ${req.url} - ${duration}ms`);
    }
  });
  next();
});

// Optimize database queries
const getBookings = async (userId: string) => {
  return await Booking.find({ userId })
    .populate('spaceId', 'name type')  // Only populate needed fields
    .select('-__v')                   // Exclude version field
    .lean()                          // Return plain objects
    .limit(50);                      // Limit results
};

// Add caching
const cache = new Map();
const getCachedSpaces = async () => {
  const cacheKey = 'active-spaces';
  if (cache.has(cacheKey)) {
    return cache.get(cacheKey);
  }
  
  const spaces = await Space.find({ status: 'available' }).lean();
  cache.set(cacheKey, spaces);
  setTimeout(() => cache.delete(cacheKey), 5 * 60 * 1000); // 5 min cache
  
  return spaces;
};
```

### 2. Memory Leaks

**Symptoms:**
- Memory usage continuously increasing
- Application crashes with out-of-memory
- Performance degrading over time

**Diagnosis:**
```bash
# Monitor memory usage
pm2 show space-management-api

# Generate heap snapshot
node --inspect dist/index.js
# Then use Chrome DevTools to analyze memory

# Check for event listener leaks
node -e "
process.on('warning', (warning) => {
  console.warn(warning.name);
  console.warn(warning.message);
  console.warn(warning.stack);
});
// Run your application code
"
```

**Solutions:**
```typescript
// Fix event listener leaks
const cleanupHandlers = new Set();

app.use((req, res, next) => {
  const cleanup = () => {
    // Cleanup logic here
  };
  
  res.on('finish', cleanup);
  res.on('error', cleanup);
  cleanupHandlers.add(cleanup);
  
  next();
});

// Periodic cleanup
setInterval(() => {
  cleanupHandlers.clear();
  if (global.gc) {
    global.gc();
  }
}, 5 * 60 * 1000);  // Every 5 minutes

// Limit concurrent connections
app.use((req, res, next) => {
  if (process.memoryUsage().heapUsed > 1024 * 1024 * 1024) {  // 1GB limit
    return res.status(503).json({ message: 'Service temporarily unavailable' });
  }
  next();
});
```

## Deployment Issues

### 1. Build Failures

**Symptoms:**
- TypeScript compilation errors
- Missing dependencies in production
- Build artifacts not generated

**Diagnosis:**
```bash
# Check TypeScript configuration
npx tsc --noEmit

# Verify all dependencies
npm ls --prod
npm audit

# Check build process
npm run build 2>&1 | tee build.log
```

**Solutions:**
```bash
# Fix TypeScript issues
npm run lint
npx tsc --noEmit --skipLibCheck

# Ensure production dependencies
npm ci --only=production

# Clear build cache
rm -rf dist node_modules package-lock.json
npm install
npm run build
```

### 2. Environment Configuration

**Symptoms:**
- Environment variables not loaded
- Wrong configuration for environment
- Secrets not found

**Diagnosis:**
```bash
# Check environment loading
node -e "console.log(Object.keys(process.env).filter(k => k.includes('JWT')))"

# Verify .env file loading
node -e "
require('dotenv').config();
console.log('JWT_SECRET length:', process.env.JWT_SECRET?.length);
"
```

**Solutions:**
```bash
# Ensure environment variables are set
export NODE_ENV=production
export JWT_SECRET="your-secret-here"

# Use proper .env file loading
# In your main application file:
import dotenv from 'dotenv';
import path from 'path';

const envFile = process.env.NODE_ENV === 'production' 
  ? '.env.production' 
  : `.env.${process.env.NODE_ENV || 'development'}`;

dotenv.config({ path: path.resolve(process.cwd(), envFile) });
```

## Testing Problems

### 1. Tests Failing

**Symptoms:**
- Unit tests failing unexpectedly
- Integration tests timing out
- Database tests interfering with each other

**Diagnosis:**
```bash
# Run tests with verbose output
npm test -- --verbose

# Run specific test file
npm test -- --testNamePattern="Auth Controller"

# Check test database
echo $NODE_ENV  # Should be 'test'
mongosh "$DATABASE_URL" --eval "db.getName()"
```

**Solutions:**
```typescript
// Use proper test isolation
beforeEach(async () => {
  await User.deleteMany({});
  await Booking.deleteMany({});
  await Space.deleteMany({});
});

// Use test-specific database
const getTestDatabaseUrl = () => {
  const testDbName = `test_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  return process.env.DATABASE_URL?.replace(/\/[^\/]*$/, `/${testDbName}`);
};

// Increase test timeouts for integration tests
describe('Integration tests', () => {
  jest.setTimeout(30000);  // 30 seconds
  
  test('should create booking', async () => {
    // Test implementation
  });
});
```

### 2. Test Environment Issues

**Symptoms:**
- Tests connecting to production database
- Environment variables not loaded
- Redis/MongoDB not available

**Solutions:**
```bash
# Set up test environment
export NODE_ENV=test
export DATABASE_URL="mongodb://localhost:27017/test_db"
export REDIS_URL="redis://localhost:6379/1"

# Use MongoDB Memory Server for tests
npm install --save-dev mongodb-memory-server

# In test setup:
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongoServer: MongoMemoryServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  const mongoUri = mongoServer.getUri();
  await mongoose.connect(mongoUri);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});
```

## Development Environment

### 1. Hot Reload Not Working

**Symptoms:**
- Changes not reflected in development
- Server not restarting on file changes
- TypeScript compilation issues

**Solutions:**
```bash
# Check nodemon configuration
cat nodemon.json

# Use tsx for better TypeScript support
npm run dev  # Should use: nodemon --exec "node --import tsx" src/index.ts

# Clear Node.js cache
rm -rf node_modules/.cache
npm run dev
```

### 2. IDE/Editor Issues

**Symptoms:**
- TypeScript errors in editor
- Import paths not resolving
- Linting not working

**Solutions:**
```json
// tsconfig.json
{
  "compilerOptions": {
    "moduleResolution": "node",
    "esModuleInterop": true,
    "allowSyntheticDefaultImports": true,
    "baseUrl": "./",
    "paths": {
      "@/*": ["src/*"]
    }
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}

// .vscode/settings.json
{
  "typescript.preferences.importModuleSpecifier": "relative",
  "editor.codeActionsOnSave": {
    "source.fixAll.eslint": true
  }
}
```

## Logging and Monitoring

### 1. Missing Logs

**Symptoms:**
- No application logs
- Logs not rotating
- Missing error details

**Solutions:**
```typescript
// Implement structured logging
import winston from 'winston';

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' }),
    new winston.transports.Console({
      format: winston.format.simple()
    })
  ]
});

// Use logger throughout application
logger.info('Server started', { port: process.env.PORT });
logger.error('Database connection failed', { error: error.message });
```

### 2. Performance Monitoring

**Solutions:**
```typescript
// Add performance monitoring
import { performance } from 'perf_hooks';

const performanceMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const start = performance.now();
  
  res.on('finish', () => {
    const duration = performance.now() - start;
    logger.info('Request completed', {
      method: req.method,
      url: req.url,
      statusCode: res.statusCode,
      duration: `${duration.toFixed(2)}ms`,
      userAgent: req.get('User-Agent')
    });
  });
  
  next();
};

app.use(performanceMiddleware);
```

## Emergency Procedures

### 1. Service Down

**Immediate Actions:**
```bash
# 1. Check if service is running
pm2 status
systemctl status space-management-api

# 2. Restart service
pm2 restart space-management-api

# 3. Check logs for errors
pm2 logs space-management-api --lines 100

# 4. Verify health endpoints
curl http://localhost:4000/health

# 5. Check dependencies
ping database-host
redis-cli ping
```

### 2. Database Issues

**Immediate Actions:**
```bash
# 1. Check database connectivity
mongosh "$DATABASE_URL" --eval "db.runCommand({ping: 1})"

# 2. Check connection pool
mongosh "$DATABASE_URL" --eval "db.runCommand({serverStatus: 1}).connections"

# 3. Restart application to reset connections
pm2 restart space-management-api

# 4. Monitor query performance
mongosh "$DATABASE_URL" --eval "db.runCommand({currentOp: true})"
```

### 3. High Load

**Immediate Actions:**
```bash
# 1. Check system resources
top
df -h
free -m

# 2. Scale horizontally (if using PM2 cluster)
pm2 scale space-management-api +2

# 3. Enable rate limiting
# Update rate limits to be more restrictive

# 4. Check for runaway processes
ps aux | grep node
```

### 4. Security Incident

**Immediate Actions:**
```bash
# 1. Enable maintenance mode (if available)
curl -X POST http://localhost:4000/admin/maintenance/enable

# 2. Review access logs
tail -f /var/log/nginx/access.log

# 3. Block suspicious IPs
redis-cli SET "blocked_ip:SUSPICIOUS_IP" "1" EX 3600

# 4. Change sensitive credentials
# Generate new JWT secrets
# Update database passwords
# Rotate API keys

# 5. Restart services with new credentials
pm2 restart space-management-api
```

---

## Getting Help

If you can't resolve an issue using this guide:

1. **Check GitHub Issues**: Search for similar problems in the repository
2. **Create Detailed Issue**: Include logs, environment details, and steps to reproduce
3. **Contact Development Team**: Use the contact information in the README
4. **Security Issues**: Follow the security policy in SECURITY.md

**When reporting issues, always include:**
- Node.js and npm versions
- Environment (development/staging/production)
- Error messages and stack traces
- Steps to reproduce the problem
- Relevant configuration (without sensitive data)