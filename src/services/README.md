# User Profile Management Service

## Overview

The User Profile Management Service provides comprehensive CRUD operations for user profiles with role-based access control, input validation, and security measures.

## Features

### ✅ Core Functionality

- **User Profile CRUD Operations**: Complete create, read, update, and soft delete operations
- **Role-Based Access Control**: Granular permissions based on user roles
- **Input Validation & Sanitization**: Comprehensive validation and XSS prevention
- **Soft Delete**: User deactivation without data loss
- **Pagination & Filtering**: Efficient data retrieval with search capabilities

### ✅ Security Features

- **Authentication Required**: All operations require valid JWT tokens
- **Authorization Checks**: Role-based access control for all operations
- **Input Sanitization**: XSS and injection attack prevention
- **Rate Limiting**: Protection against abuse
- **Audit Trail**: Tracking of deactivation/reactivation actions

### ✅ Performance Optimizations

- **Database Indexing**: Optimized queries with proper indexes
- **Lean Queries**: Reduced memory usage for read operations
- **Field Selection**: Only necessary fields are retrieved
- **Connection Pooling**: Efficient database connections

## User Roles & Permissions

### Regular Users

- ✅ View and update their own profile
- ❌ Cannot modify role or access other profiles
- ❌ Cannot deactivate/reactivate accounts

### Admins

- ✅ View and update their own profile
- ✅ View all user profiles (except super admins)
- ✅ Deactivate/reactivate regular users
- ✅ View users by role (except super admins)
- ❌ Cannot modify super admin accounts
- ❌ Cannot change user roles

### Super Admins

- ✅ All admin permissions
- ✅ Create/update/delete admin users
- ✅ Modify user roles
- ✅ View and manage all users including super admins
- ❌ Cannot deactivate themselves

## API Endpoints

### Profile Management

```
GET    /api/v1/auth/:id          - Get user profile
PUT    /api/v1/auth/:id          - Update user profile
DELETE /api/v1/auth/:id          - Deactivate user (admin only)
PATCH  /api/v1/auth/:id/reactivate - Reactivate user (admin only)
```

### User Listing

```
GET    /api/v1/auth/             - Get all users with pagination (admin only)
GET    /api/v1/auth/role/:role   - Get users by role (admin only)
```

### Query Parameters for User Listing

- `page` (number): Page number (default: 1)
- `limit` (number): Items per page, max 50 (default: 10)
- `role` (string): Filter by role (user, admin, super_admin)
- `search` (string): Search in name and email fields

## Error Handling

### Error Response Format

```json
{
  "success": false,
  "message": "Error description",
  "code": "ERROR_CODE",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "path": "/api/v1/auth/users",
  "method": "GET",
  "requestId": "uuid-v4"
}
```

### Common Error Codes

- `UNAUTHORIZED`: Insufficient privileges
- `VALIDATION_ERROR`: Input validation failed
- `NOT_FOUND`: User not found
- `INVALID_ID`: Invalid ObjectId format
- `DUPLICATE_KEY`: Email already exists

## Usage Examples

### Get User Profile

```typescript
// Users can access their own profile
const profile = await userService.getUserProfile(userId, requester);
```

### Update User Profile

```typescript
// Users can update their own profile (except role)
const updates = { name: 'New Name', email: 'new@email.com' };
const updated = await userService.updateUserProfile(userId, updates, requester);
```

### Get Users by Role

```typescript
// Admin only - get all admin users
const admins = await userService.getUsersByRole(userRole.ADMIN, requester);
```

### Deactivate User

```typescript
// Admin only - soft delete user
const deactivated = await userService.deactivateUser(userId, requester);
```

### Get All Users with Pagination

```typescript
// Admin only - get paginated users with filtering
const result = await userService.getAllUsers(1, 10, userRole.USER, 'search', requester);
```

## Database Schema

### User Model Fields

```typescript
interface IUser {
  _id: ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  role: userRole;
  isActive: boolean;
  isVerified: boolean;
  twoFactorEnabled: boolean;
  oauthProvider?: string;
  oauthId?: string;
  deactivatedAt?: Date;
  deactivatedBy?: ObjectId;
  createdAt: Date;
  updatedAt: Date;
}
```

### Database Indexes

- `email`: Unique index for fast email lookups
- `role + isActive`: Compound index for role-based queries
- `isActive`: Index for active user filtering
- `createdAt`: Index for sorting by creation date

## Security Considerations

### Input Validation

- Email format validation
- Name length validation (2-50 characters)
- Role validation against allowed values
- ObjectId format validation

### Input Sanitization

- HTML tag removal
- JavaScript protocol removal
- Event handler removal
- Data protocol removal

### Access Control

- Authentication required for all operations
- Role-based authorization checks
- Self-modification restrictions
- Admin privilege escalation prevention

## Performance Optimizations

### Database Queries

- Use `lean()` for read-only operations
- Select only necessary fields with `select()`
- Implement proper indexing strategy
- Use pagination for large datasets

### Caching Strategy

- Consider Redis caching for frequently accessed profiles
- Cache user role information
- Implement cache invalidation on updates

### Rate Limiting

- Profile updates: 10 per minute per user
- User listing: 100 per minute per admin
- Deactivation: 5 per minute per admin

## Testing Guidelines

### Unit Tests

- Test all service methods with various scenarios
- Mock database operations
- Test error conditions and edge cases
- Verify role-based access control

### Integration Tests

- Test complete API endpoints
- Verify authentication and authorization
- Test input validation and sanitization
- Test error handling and responses

### Performance Tests

- Test with large datasets
- Verify pagination performance
- Test concurrent access patterns
- Monitor database query performance

## Deployment Considerations

### Environment Variables

```bash
NODE_ENV=production
JWT_SECRET=your-secret-key
JWT_REFRESH_SECRET=your-refresh-secret
MONGODB_URI=your-mongodb-connection
REDIS_URL=your-redis-connection
```

### Monitoring

- Log all profile operations
- Monitor error rates and types
- Track API response times
- Monitor database performance

### Backup Strategy

- Regular database backups
- Backup user profile data
- Test restore procedures
- Document recovery processes
