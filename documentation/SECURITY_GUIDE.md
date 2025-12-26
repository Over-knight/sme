# Security and Rate Limiting Guide

## Table of Contents
- [Overview](#overview)
- [Rate Limiting](#rate-limiting)
- [Security Middleware](#security-middleware)
- [Authentication Security](#authentication-security)
- [Input Validation](#input-validation)
- [Security Headers](#security-headers)
- [Monitoring and Alerts](#monitoring-and-alerts)
- [Troubleshooting Security Issues](#troubleshooting-security-issues)
- [Security Best Practices](#security-best-practices)

## Overview

The NITHUB Space Management API implements multiple layers of security to protect against common web vulnerabilities and attacks. This includes rate limiting, input validation, authentication security, and security headers.

## Rate Limiting

### Rate Limiting Strategy
The application uses Redis-backed rate limiting with different limits for different endpoint types:

```typescript
// Configuration from src/middlewares/rateLimiters.ts

// Login attempts: 5 per 15 minutes
export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,     // 15 minutes
  max: 5,                       // 5 attempts
  standardHeaders: true,
  legacyHeaders: false,
  store: getStore('rl:login:'),
  message: {
    success: false,
    message: 'Too many login attempts. Please try again in 15 minutes.',
    code: 'LOGIN_RATE_LIMIT_EXCEEDED',
  }
});

// Registration: 3 per hour
export const registerRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,     // 1 hour
  max: 3,                       // 3 attempts
  store: getStore('rl:register:')
});

// Password reset: 3 per hour
export const passwordResetRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,     // 1 hour
  max: 3,                       // 3 attempts
  store: getStore('rl:password-reset:')
});

// General API: 1000 per hour
export const generalApiRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,     // 1 hour
  max: 1000,                    // 1000 requests
  store: getStore('rl:general:')
});

// Guest booking: 10 per hour (stricter for unauthenticated users)
export const guestBookingRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,     // 1 hour
  max: 10,                      // 10 requests
  store: getStore('rl:guest-booking:')
});
```

### Rate Limit Headers
All responses include rate limiting headers:
```http
X-RateLimit-Limit: 5
X-RateLimit-Remaining: 4
X-RateLimit-Reset: 1695123456
Retry-After: 900
```

### Redis Store Configuration
```typescript
// Redis-backed rate limiting store
const getStore = (prefix: string) => {
  if (process.env.NODE_ENV === 'test') {
    return new MemoryStore(); // Use memory store for testing
  }
  
  return new RedisStore({
    sendCommand: (...args: string[]) => redis.call(...args),
    prefix: prefix,
  });
};
```

### Rate Limiting Per Endpoint Type

| Endpoint Type | Window | Limit | Store Key Prefix |
|---------------|--------|-------|------------------|
| Login | 15 minutes | 5 requests | `rl:login:` |
| Registration | 1 hour | 3 requests | `rl:register:` |
| Password Reset | 1 hour | 3 requests | `rl:password-reset:` |
| Profile Updates | 1 hour | 20 requests | `rl:profile-update:` |
| User Listing (Admin) | 1 hour | 100 requests | `rl:user-listing:` |
| User Deactivation (Admin) | 1 hour | 50 requests | `rl:user-deactivation:` |
| Guest Booking | 1 hour | 10 requests | `rl:guest-booking:` |
| General API | 1 hour | 1000 requests | `rl:general:` |

## Security Middleware

### Helmet.js Security Headers
```typescript
// Security headers configuration
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
    },
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  }
}));
```

Headers set by Helmet:
- `Content-Security-Policy`: Prevents XSS attacks
- `X-Frame-Options`: Prevents clickjacking
- `X-Content-Type-Options`: Prevents MIME type sniffing
- `Strict-Transport-Security`: Enforces HTTPS
- `X-XSS-Protection`: Browser XSS protection

### CORS Configuration
```typescript
const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',') || [
  'http://localhost:3000',
  'http://localhost:5173',
];

app.use(cors({
  origin: allowedOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
```

### Trust Proxy Configuration
```typescript
// Trust proxy for accurate client IPs
app.set('trust proxy', process.env.TRUST_PROXY || false);
```

## Authentication Security

### JWT Token Security
```typescript
// JWT Configuration
const JWT_OPTIONS = {
  expiresIn: '15m',           // Short-lived access tokens
  issuer: 'nithub-space-api',
  audience: 'nithub-space-app'
};

const REFRESH_JWT_OPTIONS = {
  expiresIn: '7d',            // Longer-lived refresh tokens
  issuer: 'nithub-space-api',
  audience: 'nithub-space-app'
};
```

### Password Security
```typescript
// Password hashing with bcrypt
const saltRounds = 12;
const hashedPassword = await bcrypt.hash(password, saltRounds);

// Password strength requirements (enforced by validation)
const passwordSchema = Joi.string()
  .min(8)
  .max(128)
  .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
  .messages({
    'string.pattern.base': 'Password must contain at least one lowercase letter, one uppercase letter, one number, and one special character'
  });
```

### Session Security
```typescript
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',  // HTTPS only in production
    httpOnly: true,                                 // Prevent XSS
    maxAge: 24 * 60 * 60 * 1000,                   // 24 hours
    sameSite: 'strict'                              // CSRF protection
  },
  store: new RedisStore({ client: redis })          // Redis session store
}));
```

### Two-Factor Authentication (2FA)
```typescript
// 2FA implementation using TOTP
import { authenticator } from 'otplib';

// Generate 2FA secret
const secret = authenticator.generateSecret();

// Verify 2FA token
const isValid = authenticator.verify({
  token: userProvidedToken,
  secret: user.twoFactorSecret
});
```

## Input Validation

### Joi Validation Schemas
```typescript
// User registration validation
export const registerSchema = Joi.object({
  name: Joi.string().min(2).max(100).trim().required(),
  email: Joi.string().email().lowercase().trim().required(),
  password: Joi.string()
    .min(8)
    .max(128)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
    .required()
});

// Booking validation
export const guestBookingInitializeSchema = Joi.object({
  spaceId: Joi.string().pattern(/^[0-9a-fA-F]{24}$/).required(),
  guestInfo: Joi.object({
    name: Joi.string().min(2).max(100).trim().required(),
    email: Joi.string().email().lowercase().trim().required(),
    phone: Joi.string().pattern(/^\+?[1-9]\d{1,14}$/).required()
  }).required(),
  bookingDetails: Joi.object({
    startTime: Joi.date().iso().min('now').required(),
    endTime: Joi.date().iso().greater(Joi.ref('startTime')).required()
  }).required()
});
```

### Input Sanitization
```typescript
// HTML sanitization middleware
export const sanitizeBody = (req: Request, res: Response, next: NextFunction) => {
  if (req.body) {
    req.body = sanitizeObject(req.body);
  }
  next();
};

export const sanitizeQuery = (req: Request, res: Response, next: NextFunction) => {
  if (req.query) {
    req.query = sanitizeObject(req.query);
  }
  next();
};

function sanitizeObject(obj: any): any {
  if (typeof obj === 'string') {
    return validator.escape(obj.trim());
  }
  // ... additional sanitization logic
}
```

## Security Headers

### Complete Security Headers Configuration
```typescript
app.use(helmet({
  // Content Security Policy
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
    },
  },
  
  // HTTP Strict Transport Security
  hsts: {
    maxAge: 31536000,        // 1 year
    includeSubDomains: true,
    preload: true
  },
  
  // X-Frame-Options
  frameguard: { action: 'deny' },
  
  // X-Content-Type-Options
  noSniff: true,
  
  // X-XSS-Protection
  xssFilter: true,
  
  // Referrer Policy
  referrerPolicy: { policy: 'same-origin' },
  
  // Permissions Policy
  permissionsPolicy: {
    camera: [],
    microphone: [],
    geolocation: []
  }
}));
```

### Custom Security Headers
```typescript
// Custom security middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  // Remove server identification
  res.removeHeader('X-Powered-By');
  
  // Add custom security headers
  res.setHeader('X-API-Version', '1.0.0');
  res.setHeader('X-Request-ID', req.headers['x-request-id'] || uuidv4());
  
  next();
});
```

## Monitoring and Alerts

### Security Event Logging
```typescript
// Security event logger
export const logSecurityEvent = (event: string, details: any, req: Request) => {
  const securityLog = {
    timestamp: new Date().toISOString(),
    event,
    details,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    url: req.originalUrl,
    method: req.method
  };
  
  console.error('SECURITY_EVENT:', JSON.stringify(securityLog));
  
  // In production, send to monitoring service
  if (process.env.NODE_ENV === 'production') {
    // Send to Sentry, DataDog, etc.
  }
};

// Usage examples
logSecurityEvent('RATE_LIMIT_EXCEEDED', { limit: 5, window: '15m' }, req);
logSecurityEvent('INVALID_TOKEN', { tokenType: 'access' }, req);
logSecurityEvent('BRUTE_FORCE_ATTEMPT', { failedAttempts: 5 }, req);
```

### Rate Limit Monitoring
```typescript
// Monitor rate limit violations
const monitorRateLimit = (req: Request, res: Response, next: NextFunction) => {
  const remaining = parseInt(res.getHeader('X-RateLimit-Remaining') as string);
  const limit = parseInt(res.getHeader('X-RateLimit-Limit') as string);
  
  // Alert when rate limit is 80% consumed
  if (remaining < limit * 0.2) {
    logSecurityEvent('RATE_LIMIT_WARNING', {
      remaining,
      limit,
      consumedPercentage: ((limit - remaining) / limit) * 100
    }, req);
  }
  
  next();
};
```

### Failed Authentication Monitoring
```typescript
// Track failed login attempts
const trackFailedLogin = async (email: string, ip: string) => {
  const key = `failed_login:${ip}:${email}`;
  const attempts = await redis.incr(key);
  await redis.expire(key, 3600); // 1 hour expiry
  
  if (attempts >= 5) {
    logSecurityEvent('BRUTE_FORCE_DETECTED', {
      email,
      ip,
      attempts
    }, req);
    
    // Consider blocking IP temporarily
    await redis.setex(`blocked_ip:${ip}`, 3600, '1');
  }
};
```

## Troubleshooting Security Issues

### Common Security Issues and Solutions

#### 1. Rate Limit Issues

**Problem**: Users getting rate limited unexpectedly
```bash
# Check rate limit status in Redis
redis-cli
> KEYS rl:*
> GET rl:login:192.168.1.100
> TTL rl:login:192.168.1.100
```

**Solution**: 
```typescript
// Increase rate limits for specific endpoints if needed
// Or implement user-based rate limiting instead of IP-based
const userBasedRateLimit = rateLimit({
  keyGenerator: (req) => req.user?.id || req.ip,
  // ... other options
});
```

#### 2. CORS Issues

**Problem**: Frontend cannot access API
```bash
# Check CORS configuration
curl -H "Origin: https://yourdomain.com" \
     -H "Access-Control-Request-Method: POST" \
     -H "Access-Control-Request-Headers: X-Requested-With" \
     -X OPTIONS \
     https://api.yourdomain.com/api/v1/auth/login
```

**Solution**:
```typescript
// Update CORS configuration
const allowedOrigins = [
  'https://yourdomain.com',
  'https://www.yourdomain.com',
  // Add your frontend domains
];
```

#### 3. JWT Token Issues

**Problem**: Tokens expiring too quickly or not working
```bash
# Decode JWT token to check expiry
echo "eyJhbGci..." | base64 -d | jq .

# Check token in application
node -e "
const jwt = require('jsonwebtoken');
const token = 'your-token-here';
try {
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  console.log('Token valid:', decoded);
} catch (err) {
  console.error('Token invalid:', err.message);
}
"
```

**Solution**:
```typescript
// Implement token refresh logic
app.use('/api/v1', (req, res, next) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (token && isTokenExpiringSoon(token)) {
    res.setHeader('X-Token-Refresh-Required', 'true');
  }
  next();
});
```

#### 4. Session Issues

**Problem**: Sessions not persisting or being lost
```bash
# Check Redis session store
redis-cli
> KEYS sess:*
> GET "sess:session-id-here"
```

**Solution**:
```typescript
// Ensure session configuration is correct
app.use(session({
  // ... other options
  store: new RedisStore({
    client: redis,
    ttl: 86400 // 24 hours
  }),
  rolling: true // Reset expiry on activity
}));
```

#### 5. Input Validation Failures

**Problem**: Valid input being rejected
```bash
# Test validation with curl
curl -X POST https://api.yourdomain.com/api/v1/auth/register \
     -H "Content-Type: application/json" \
     -d '{"name":"Test User","email":"test@example.com","password":"ValidPass123!"}'
```

**Solution**:
```typescript
// Add detailed validation error messages
const validationMiddleware = (schema: Joi.Schema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const { error } = schema.validate(req.body, { abortEarly: false });
    if (error) {
      const details = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message
      }));
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        details
      });
    }
    next();
  };
};
```

### Security Audit Checklist

**Authentication & Authorization**
- [ ] Strong password requirements enforced
- [ ] JWT tokens have reasonable expiry times
- [ ] Refresh token rotation implemented
- [ ] Role-based access control working
- [ ] 2FA available for admin accounts

**Input Validation**
- [ ] All inputs validated with Joi schemas
- [ ] SQL injection protection (using ODM)
- [ ] XSS protection (input sanitization)
- [ ] File upload restrictions in place
- [ ] Request size limits configured

**Network Security**
- [ ] HTTPS enforced in production
- [ ] CORS properly configured
- [ ] Security headers implemented
- [ ] Rate limiting configured
- [ ] IP-based blocking for abuse

**Data Protection**
- [ ] Sensitive data encrypted at rest
- [ ] Database connections encrypted
- [ ] Environment variables secured
- [ ] Logs don't contain sensitive data
- [ ] Soft delete implemented

**Monitoring & Logging**
- [ ] Security events logged
- [ ] Failed authentication tracked
- [ ] Rate limit violations monitored
- [ ] Error monitoring configured
- [ ] Health checks implemented

### Emergency Security Procedures

#### 1. Suspected Brute Force Attack
```bash
# Block suspicious IPs immediately
redis-cli SET "blocked_ip:192.168.1.100" "1" EX 3600

# Check attack patterns
grep "LOGIN_RATE_LIMIT_EXCEEDED" /var/log/app.log | \
  awk '{print $5}' | sort | uniq -c | sort -nr

# Temporarily increase rate limits if needed
# Update rate limiter configuration and restart
```

#### 2. JWT Secret Compromise
```bash
# 1. Generate new JWT secrets
openssl rand -base64 32  # New JWT_SECRET
openssl rand -base64 32  # New JWT_REFRESH_SECRET

# 2. Update environment variables
# 3. Restart application (invalidates all existing tokens)
pm2 restart space-management-api

# 4. Force all users to re-login
redis-cli FLUSHDB  # Clear all sessions and rate limits
```

#### 3. Database Security Incident
```bash
# 1. Immediately change database passwords
# 2. Review database access logs
# 3. Check for unauthorized data access
# 4. Implement additional monitoring
# 5. Consider rotating encryption keys
```

## Security Best Practices

### Development Security
- Never commit secrets to version control
- Use environment variables for all configuration
- Implement security testing in CI/CD pipeline
- Regular dependency updates and vulnerability scans
- Code review for security considerations

### Production Security
- Regular security audits and penetration testing
- Monitoring and alerting for security events
- Incident response plan and procedures
- Regular backup and recovery testing
- Security training for development team

### Compliance Considerations
- GDPR compliance for user data
- Regular security assessments
- Documentation of security measures
- Data retention and deletion policies
- Access logging and audit trails

---

For additional security concerns or questions, contact the security team or create a security issue in the GitHub repository.