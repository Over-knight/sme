# Deployment Guide

## Table of Contents
- [Overview](#overview)
- [Prerequisites](#prerequisites)
- [Environment Setup](#environment-setup)
- [Local Development](#local-development)
- [Staging Deployment](#staging-deployment)
- [Production Deployment](#production-deployment)
- [Docker Deployment](#docker-deployment)
- [Environment Variables](#environment-variables)
- [Database Setup](#database-setup)
- [Monitoring and Health Checks](#monitoring-and-health-checks)
- [Troubleshooting](#troubleshooting)
- [Rollback Procedures](#rollback-procedures)

## Overview

The NITHUB Space Management Backend can be deployed in multiple environments:
- **Development**: Local development with hot reload
- **Staging**: Pre-production testing environment
- **Production**: Live production environment with optimizations

**Primary Deployment Target**: Nithub production server infrastructure  


## Prerequisites

### System Requirements
- Node.js v18.0.0 or higher
- npm v9.0.0 or higher
- MongoDB 5.0+ (Atlas recommended for production)
- Redis 6.0+ (for rate limiting and caching)
- Git for version control

### Development Tools
- Docker and Docker Compose (optional)
- PM2 for process management (production)
- SSL certificates (production)

## Environment Setup

### Development Dependencies
```bash
# Install global tools
npm install -g pm2 nodemon typescript

# Clone repository
git clone https://github.com/nithubunilag/space-management-be.git
cd space-management-be

# Install dependencies
npm install
```

### Environment Configuration Files

Create environment-specific configuration files:

**.env.development**
```env
NODE_ENV=development
PORT=4000
MONGO_URI=mongodb://localhost:27017/space_management_dev
REDIS_URL=redis://localhost:6379
JWT_SECRET=your-dev-jwt-secret
JWT_REFRESH_SECRET=your-dev-refresh-secret
SESSION_SECRET=your-dev-session-secret
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:5173
TRUST_PROXY=false
```

**.env.staging**
```env
NODE_ENV=staging
PORT=4000
DATABASE_URL=mongodb+srv://username:password@cluster.mongodb.net/space_management_staging
REDIS_URL=redis://your-redis-staging-url:6379
JWT_SECRET=your-staging-jwt-secret
JWT_REFRESH_SECRET=your-staging-refresh-secret
SESSION_SECRET=your-staging-session-secret
ALLOWED_ORIGINS=https://staging.yourdomain.com
TRUST_PROXY=1
```

**.env.production**
```env
NODE_ENV=production
PORT=4000
DATABASE_URL=mongodb+srv://username:password@cluster-prod.mongodb.net/space_management_prod
REDIS_URL=redis://your-redis-prod-url:6379
JWT_SECRET=your-production-jwt-secret
JWT_REFRESH_SECRET=your-production-refresh-secret
SESSION_SECRET=your-production-session-secret
ALLOWED_ORIGINS=https://yourdomain.com
TRUST_PROXY=1

# Email configuration
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password

# Monitoring
LOG_LEVEL=error
ENABLE_LOGGING=true
```

## Local Development

### Quick Start
```bash
# Install dependencies
npm install

# Start development server with hot reload
npm run dev

# In another terminal, start MongoDB and Redis
mongod
redis-server

# Set up database indexes
npm run migrate:indexes

# Seed database with sample data
npm run seed:all
```

### Development Workflow
```bash
# Run tests
npm run test

# Run linting
npm run lint

# Format code
npm run format

# Build for production testing
npm run build

# Test production build locally
npm run start
```

## Staging Deployment

### Manual Staging Deployment
```bash
# 1. Connect to staging server
ssh user@staging-server.com

# 2. Pull latest changes
git pull origin dev

# 3. Install dependencies
npm ci --only=production

# 4. Build application
npm run build

# 5. Set up database indexes
npm run migrate:indexes

# 6. Restart application with PM2
pm2 restart space-management-api

# 7. Verify deployment
curl https://staging.yourdomain.com/health
```

### Automated CI/CD Staging
GitHub Actions automatically deploys to staging on push to `dev` branch:

```yaml
# .github/workflows/staging.yml
name: Deploy to Staging
on:
  push:
    branches: [ dev ]
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'
      - name: Install dependencies
        run: npm ci
      - name: Run tests
        run: npm test
      - name: Build application
        run: npm run build
      - name: Deploy to staging
        run: |
          # Add your staging deployment commands here
```

## Production Deployment

### Pre-deployment Checklist
- [ ] All tests passing
- [ ] Security review completed
- [ ] Environment variables configured
- [ ] Database backups completed
- [ ] SSL certificates valid
- [ ] Monitoring alerts configured
- [ ] Rollback plan prepared

### Production Deployment Steps

#### Option 1: Nithub Server Deployment
```bash
# 1. Connect to production server
ssh user@production-server.nithub.com

# 2. Navigate to application directory
cd /var/www/space-management-be

# 3. Create backup
cp -r . ../space-management-be-backup-$(date +%Y%m%d-%H%M%S)

# 4. Pull latest stable version
git pull origin main

# 5. Install production dependencies
npm ci --only=production

# 6. Build application
npm run build

# 7. Run database migrations if needed
npm run migrate:indexes

# 8. Restart application with zero downtime
pm2 reload space-management-api

# 9. Verify deployment
curl https://api.nithub.com/health
```



### Production PM2 Configuration

**ecosystem.config.js**
```javascript
module.exports = {
  apps: [{
    name: 'space-management-api',
    script: 'dist/index.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 4000
    },
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_file: './logs/combined.log',
    time: true,
    max_memory_restart: '1G',
    node_args: '--max-old-space-size=1024'
  }]
};
```

Start with PM2:
```bash
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

## Docker Deployment

### Dockerfile
```dockerfile
FROM node:18-alpine

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy source code
COPY . .

# Build application
RUN npm run build

# Create non-root user
RUN addgroup -g 1001 -S nodejs
RUN adduser -S nodejs -u 1001

# Change ownership
RUN chown -R nodejs:nodejs /app
USER nodejs

# Expose port
EXPOSE 4000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:4000/health || exit 1

# Start application
CMD ["npm", "start"]
```

### Docker Compose for Development
```yaml
# docker-compose.yml
version: '3.8'
services:
  app:
    build: .
    ports:
      - "4000:4000"
    environment:
      - NODE_ENV=development
      - MONGO_URI=mongodb://mongo:27017/space_management
      - REDIS_URL=redis://redis:6379
    depends_on:
      - mongo
      - redis
    volumes:
      - .:/app
      - /app/node_modules

  mongo:
    image: mongo:5.0
    ports:
      - "27017:27017"
    volumes:
      - mongo_data:/data/db

  redis:
    image: redis:6.2-alpine
    ports:
      - "6379:6379"

volumes:
  mongo_data:
```

Deploy with Docker:
```bash
# Development
docker-compose up -d

# Production build
docker build -t space-management-api .
docker run -d --name space-management-api -p 4000:4000 space-management-api
```

## Environment Variables

### Required Variables
```env
# Application
NODE_ENV=production
PORT=4000

# Database
DATABASE_URL=mongodb+srv://user:pass@cluster.mongodb.net/dbname
MONGO_URI=mongodb://localhost:27017/space_management (alternative to DATABASE_URL)

# Authentication
JWT_SECRET=your-super-secure-jwt-secret
JWT_REFRESH_SECRET=your-super-secure-refresh-secret
SESSION_SECRET=your-super-secure-session-secret

# Security
ALLOWED_ORIGINS=https://yourdomain.com,https://www.yourdomain.com
TRUST_PROXY=1

# Caching
REDIS_URL=redis://username:password@host:port
```

### Optional Variables
```env
# Email
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@domain.com
SMTP_PASS=your-app-password

# Logging
LOG_LEVEL=info
ENABLE_LOGGING=true

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
```

### Generating Secrets
```bash
# Generate secure secrets
openssl rand -base64 32  # For JWT_SECRET
openssl rand -base64 32  # For JWT_REFRESH_SECRET
openssl rand -base64 32  # For SESSION_SECRET

# Or use the provided script
node scripts/generate-secrets.ts
```

## Database Setup

### MongoDB Atlas Setup
1. Create MongoDB Atlas account
2. Create new cluster
3. Configure network access (whitelist IPs)
4. Create database user
5. Get connection string
6. Configure in environment variables

### Local MongoDB Setup
```bash
# Install MongoDB
# macOS
brew install mongodb-community

# Ubuntu
sudo apt-get install mongodb

# Start MongoDB
brew services start mongodb-community  # macOS
sudo systemctl start mongod           # Ubuntu

# Create database and user
mongo
> use space_management
> db.createUser({
    user: "api_user",
    pwd: "secure_password",
    roles: [{role: "readWrite", db: "space_management"}]
  })
```

### Database Indexes
```bash
# Create required indexes for performance
npm run migrate:indexes

# This creates indexes for:
# - Space: type, status, capacity, rates, text search
# - Booking: spaceId, userId, status, times, overlap detection
# - User: email uniqueness
```

## Monitoring and Health Checks

### Health Check Endpoints
```bash
# Basic health check
curl https://yourdomain.com/
# Returns: {"success": true, "message": "API is running", "status": "healthy"}

# Comprehensive health check
curl https://yourdomain.com/health
# Returns: Database status, Redis status, memory usage, uptime
```

### Application Monitoring
```bash
# PM2 monitoring
pm2 monit

# View logs
pm2 logs space-management-api

# Application metrics
pm2 show space-management-api
```

### Database Monitoring
```javascript
// MongoDB monitoring queries
db.runCommand({serverStatus: 1})  // Server statistics
db.stats()                        // Database statistics
db.spaces.getIndexes()           // Index information
```

### Error Monitoring
Set up error monitoring with services like:
- Sentry for error tracking
- New Relic for performance monitoring
- DataDog for infrastructure monitoring

## Troubleshooting

### Common Issues

#### 1. Database Connection Issues
```bash
# Check MongoDB connection
mongo "mongodb+srv://cluster.mongodb.net/test" --username username

# Verify environment variables
echo $DATABASE_URL

# Test connection from application
node -e "
const mongoose = require('mongoose');
mongoose.connect(process.env.DATABASE_URL)
  .then(() => console.log('Connected successfully'))
  .catch(err => console.error('Connection failed:', err));
"
```

#### 2. Redis Connection Issues
```bash
# Test Redis connection
redis-cli ping

# Check Redis URL format
echo $REDIS_URL

# Test from Node.js
node -e "
const Redis = require('ioredis');
const redis = new Redis(process.env.REDIS_URL);
redis.ping().then(console.log).catch(console.error);
"
```

#### 3. Authentication Issues
```bash
# Verify JWT secret is set
echo $JWT_SECRET | wc -c  # Should be > 32 characters

# Test token generation
curl -X POST http://localhost:4000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password"}'
```

#### 4. Performance Issues
```bash
# Check memory usage
pm2 show space-management-api

# Monitor database queries
# Enable MongoDB profiler
db.setProfilingLevel(2)
db.system.profile.find().sort({ts: -1}).limit(5)

# Check slow queries
db.system.profile.find({millis: {$gt: 100}})
```

#### 5. Rate Limiting Issues
```bash
# Check Redis for rate limit data
redis-cli
> KEYS rl:*
> TTL rl:general:127.0.0.1

# Verify rate limit configuration
curl -I http://localhost:4000/api/v1/auth/login
# Check headers: X-RateLimit-*
```

### Log Analysis
```bash
# View application logs
pm2 logs space-management-api --lines 100

# Search for errors
pm2 logs space-management-api | grep ERROR

# Analyze access patterns
grep -c "POST /api/v1/auth/login" /var/log/nginx/access.log
```

### Performance Tuning
```bash
# Optimize Node.js memory
node --max-old-space-size=2048 dist/index.js

# Enable compression
# Add compression middleware in Express

# Database query optimization
# Ensure proper indexing
npm run migrate:indexes

# Monitor query performance
db.runCommand({currentOp: true})
```

## Rollback Procedures

### Quick Rollback
```bash
# Stop current application
pm2 stop space-management-api

# Restore from backup
cp -r ../space-management-be-backup-YYYYMMDD-HHMMSS/* .

# Restart application
pm2 start space-management-api

# Verify rollback
curl https://yourdomain.com/health
```

### Git-based Rollback
```bash
# Find previous stable version
git log --oneline -10

# Rollback to specific commit
git checkout <previous-commit-hash>

# Rebuild and restart
npm ci --only=production
npm run build
pm2 restart space-management-api
```

### Database Rollback
```bash
# Restore database from backup
mongorestore --uri="mongodb+srv://..." --drop /path/to/backup

# Or restore to specific point in time (MongoDB Atlas)
# Use Atlas UI for point-in-time recovery
```

### Emergency Procedures
```bash
# 1. Enable maintenance mode (if implemented)
curl -X POST https://yourdomain.com/admin/maintenance/enable

# 2. Route traffic to backup deployment
# Update DNS or load balancer configuration

# 3. Investigate and fix issues
pm2 logs space-management-api --lines 1000

# 4. Test fix on staging first
git checkout staging
# Deploy and test

# 5. Deploy fix to production
git checkout main
git merge staging
# Deploy following normal procedures

# 6. Disable maintenance mode
curl -X POST https://yourdomain.com/admin/maintenance/disable
```

## Security Considerations

### Production Security Checklist
- [ ] SSL certificates installed and configured
- [ ] Environment variables secured (not in version control)
- [ ] Database connection encrypted
- [ ] Rate limiting configured
- [ ] CORS configured with specific origins
- [ ] Security headers enabled (Helmet.js)
- [ ] Input validation on all endpoints
- [ ] Error messages don't expose sensitive information
- [ ] Regular security updates applied
- [ ] Access logs enabled and monitored

### Network Security
```bash
# Configure firewall
sudo ufw allow 22    # SSH
sudo ufw allow 80    # HTTP
sudo ufw allow 443   # HTTPS
sudo ufw deny 4000   # Application port (should be behind reverse proxy)
sudo ufw enable

# Configure nginx reverse proxy
# /etc/nginx/sites-available/space-management-api
server {
    listen 443 ssl;
    server_name yourdomain.com;
    
    ssl_certificate /path/to/certificate.crt;
    ssl_certificate_key /path/to/private.key;
    
    location / {
        proxy_pass http://localhost:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

---

## Additional Resources

- [Node.js Production Best Practices](https://nodejs.org/en/docs/guides/nodejs-docker-webapp/)
- [MongoDB Production Deployment](https://docs.mongodb.com/manual/administration/production-notes/)
- [PM2 Documentation](https://pm2.keymetrics.io/docs/)
- [Docker Best Practices](https://docs.docker.com/develop/dev-best-practices/)
- [Nginx Configuration](https://nginx.org/en/docs/)

For additional support, contact the development team or create an issue in the GitHub repository.