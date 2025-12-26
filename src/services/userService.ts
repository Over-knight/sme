import { User, IUser } from '../models/userModel';
import * as role from '../types/role';

export class UserServiceError extends Error {
  constructor(
    message: string,
    public statusCode: number = 400,
    public code?: string,
  ) {
    super(message);
    this.name = 'UserServiceError';
  }
}

export class UnauthorizedError extends UserServiceError {
  constructor(message: string = 'Unauthorized access') {
    super(message, 403, 'UNAUTHORIZED');
  }
}

export class ValidationError extends UserServiceError {
  constructor(message: string) {
    super(message, 400, 'VALIDATION_ERROR');
  }
}

export class NotFoundError extends UserServiceError {
  constructor(message: string = 'User not found') {
    super(message, 404, 'NOT_FOUND');
  }
}

// Input validation interface
interface UserUpdateData {
  firstName?: string;
  lastName?: string;
  email?: string;
  role?: typeof role.UserRole[keyof typeof role.UserRole];
  isActive?: boolean;
  twoFactorEnabled?: boolean;
}

class UserService {
  /**
   * Get user profile with role-based access control
   * @param userId - ID of the user to retrieve
   * @param requester - The authenticated user making the request
   * @returns User profile or null if not found
   */
  async getUserProfile(userId: string, requester: IUser): Promise<IUser | null> {
    try {
      if (!this.canAccessUserProfile(userId, requester)) {
        throw new UnauthorizedError('Insufficient privileges to access this profile');
      }

      const user = await User.findById(userId)
        .select('-passwordHash -refreshToken -twoFactorSecret -verificationToken')
        .lean();

      if (!user) {
        throw new NotFoundError();
      }

      return user as unknown as IUser;
    } catch (error) {
      if (error instanceof UserServiceError) {
        throw error;
      }
      throw new UserServiceError('Failed to retrieve user profile', 500);
    }
  }

  /**
   * Update user profile with validation and role-based access control
   * @param userId - ID of the user to update
   * @param updates - Object containing fields to update
   * @param requester - The authenticated user making the request
   * @returns Updated user profile
   */
  async updateUserProfile(
    userId: string,
    updates: UserUpdateData,
    requester: IUser,
  ): Promise<IUser | null> {
    try {
      if (!this.canUpdateUserProfile(userId, updates, requester)) {
        throw new UnauthorizedError('Insufficient privileges to update this profile');
      }

      const validatedUpdates = await this.validateAndSanitizeUpdates(updates);

      const targetUser = await User.findById(userId);
      if (!targetUser) {
        throw new NotFoundError();
      }

      if (updates.role && !this.canModifyRole(requester, targetUser, updates.role)) {
        throw new UnauthorizedError('Cannot modify user role with current privileges');
      }

      const updatedUser = await User.findByIdAndUpdate(userId, validatedUpdates, {
        new: true,
        runValidators: true,
        select: '-passwordHash -refreshToken -twoFactorSecret -verificationToken',
      });

      if (!updatedUser) {
        throw new NotFoundError();
      }

      return updatedUser;
    } catch (error) {
      if (error instanceof UserServiceError) {
        throw error;
      }
      throw new UserServiceError('Failed to update user profile', 500);
    }
  }

  /**
   * Get users by role with admin-only access
   * @param roleValue - Role to filter by
   * @param requester - The authenticated user making the request
   * @returns Array of users with the specified role
   */
  async getUsersByRole(roleValue: typeof role.UserRole[keyof typeof role.UserRole], requester: IUser): Promise<IUser[]> {
    try {
      if (!this.isAdmin(requester)) {
        throw new UnauthorizedError('Only administrators can view users by role');
      }

      if (requester.role === role.UserRole.ADMIN && roleValue === role.UserRole.SUPER_ADMIN) {
        throw new UnauthorizedError('Regular admins cannot view super admin users');
      }

      const users = await User.find({
        role: roleValue,
        isActive: true,
      })
        .select('-passwordHash -refreshToken -twoFactorSecret -verificationToken')
        .lean()
        .sort({ createdAt: -1 });

      return users as unknown as IUser[];
    } catch (error) {
      if (error instanceof UserServiceError) {
        throw error;
      }
      throw new UserServiceError('Failed to retrieve users by role', 500);
    }
  }

  /**
   * Deactivate user (soft delete) with admin-only access
   * @param userId - ID of the user to deactivate
   * @param requester - The authenticated user making the request
   * @returns Deactivated user profile
   */
  async deactivateUser(userId: string, requester: IUser): Promise<IUser | null> {
    try {
      // Check admin privileges
      if (!this.isAdmin(requester)) {
        throw new UnauthorizedError('Only administrators can deactivate users');
      }

      const targetUser = await User.findById(userId);
      if (!targetUser) {
        throw new NotFoundError();
      }

      if (requester._id.toString() === userId) {
        throw new ValidationError('Cannot deactivate your own account');
      }

      if (requester.role === role.UserRole.ADMIN && targetUser.role === role.UserRole.SUPER_ADMIN) {
        throw new UnauthorizedError('Regular admins cannot deactivate super admin accounts');
      }

      const deactivatedUser = await User.findByIdAndUpdate(
        userId,
        {
          isActive: false,
          deactivatedAt: new Date(),
          deactivatedBy: requester._id,
        },
        {
          new: true,
          select: '-passwordHash -refreshToken -twoFactorSecret -verificationToken',
        },
      );

      return deactivatedUser;
    } catch (error) {
      if (error instanceof UserServiceError) {
        throw error;
      }
      throw new UserServiceError('Failed to deactivate user', 500);
    }
  }

  /**
   * Reactivate a deactivated user (admin only)
   * @param userId - ID of the user to reactivate
   * @param requester - The authenticated user making the request
   * @returns Reactivated user profile
   */
  async reactivateUser(userId: string, requester: IUser): Promise<IUser | null> {
    try {
      // Check admin privileges
      if (!this.isAdmin(requester)) {
        throw new UnauthorizedError('Only administrators can reactivate users');
      }

      const reactivatedUser = await User.findByIdAndUpdate(
        userId,
        {
          isActive: true,
          $unset: { deactivatedAt: 1, deactivatedBy: 1 },
        },
        {
          new: true,
          select: '-passwordHash -refreshToken -twoFactorSecret -verificationToken',
        },
      );

      if (!reactivatedUser) {
        throw new NotFoundError();
      }

      return reactivatedUser;
    } catch (error) {
      if (error instanceof UserServiceError) {
        throw error;
      }
      throw new UserServiceError('Failed to reactivate user', 500);
    }
  }

  /**
   * Get all users with pagination and filtering (admin only)
   * @param page - Page number (default: 1)
   * @param limit - Items per page (default: 10, max: 50)
   * @param roleValue - Optional role filter
   * @param search - Optional search term for name/email
   * @param requester - The authenticated user making the request
   * @returns Paginated users list
   */
  async getAllUsers(
    requester: IUser,
    page: number = 1,
    limit: number = 10,
    roleValue?: typeof role.UserRole[keyof typeof role.UserRole],
    search?: string,
  ): Promise<{ users: IUser[]; total: number; page: number; totalPages: number }> {
    try {
      // Check admin privileges
      if (!this.isAdmin(requester)) {
        throw new UnauthorizedError('Only administrators can view all users');
      }

      // Build query
      const query: any = { isActive: true };

      if (roleValue) {
        query.role = roleValue;
      }

      if (search) {
        const sanitizedSearch = this.sanitizeInput(search);
        query.$or = [
          { firstName: { $regex: sanitizedSearch, $options: 'i' } },
          { lastName: { $regex: sanitizedSearch, $options: 'i' } },
          { email: { $regex: sanitizedSearch, $options: 'i' } },
        ];
      }

      // Regular admins cannot see super admin users
      if (requester.role === role.UserRole.ADMIN) {
        query.role = { $ne: role.UserRole.SUPER_ADMIN };
      }

      // Execute query with pagination
      const skip = (page - 1) * limit;

      const [users, total] = await Promise.all([
        User.find(query)
          .select('-passwordHash -refreshToken -twoFactorSecret -verificationToken')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        User.countDocuments(query),
      ]);

      return {
        users: users as unknown as IUser[],
        total,
        page,
        totalPages: Math.ceil(total / limit),
      };
    } catch (error) {
      if (error instanceof UserServiceError) {
        throw error;
      }
      throw new UserServiceError('Failed to retrieve users', 500);
    }
  }

  // Private helper methods

  private canAccessUserProfile(userId: string, requester: IUser): boolean {
    // Users can access their own profile
    if (requester._id.toString() === userId) {
      return true;
    }

    // Admins can access any profile
    return this.isAdmin(requester);
  }

  private canUpdateUserProfile(userId: string, updates: UserUpdateData, requester: IUser): boolean {
    // Users can update their own profile (except role)
    if (requester._id.toString() === userId && !updates.role) {
      return true;
    }

    // Only admins can update other users
    return this.isAdmin(requester);
  }

  private canModifyRole(requester: IUser, targetUser: IUser, _newRole: typeof role.UserRole[keyof typeof role.UserRole]): boolean {
    void _newRole;
    // Only super admins can modify roles
    if (requester.role !== role.UserRole.SUPER_ADMIN) {
      return false;
    }

    // Cannot modify super admin accounts
    if (targetUser.role === role.UserRole.SUPER_ADMIN) {
      return false;
    }

    return true;
  }

  private isAdmin(requester: IUser): boolean {
    return requester.role === role.UserRole.ADMIN || requester.role === role.UserRole.SUPER_ADMIN;
  }

  private async validateAndSanitizeUpdates(updates: UserUpdateData): Promise<Partial<IUser>> {
    const validatedUpdates: Partial<IUser> = {};

    if (updates.firstName !== undefined) {
      validatedUpdates.firstName = this.sanitizeInput(updates.firstName);
    }

    if (updates.lastName !== undefined) {
      validatedUpdates.lastName = this.sanitizeInput(updates.lastName);
    }

    if (updates.email !== undefined) {
      // Check if email is already taken by another user
      const existingUser = await User.findOne({ email: updates.email });
      if (existingUser) {
        throw new ValidationError('Email is already in use');
      }
      validatedUpdates.email = updates.email.toLowerCase().trim();
    }

    if (updates.role !== undefined) {
      validatedUpdates.role = updates.role;
    }

    if (updates.isActive !== undefined) {
      validatedUpdates.isActive = Boolean(updates.isActive);
    }

    if (updates.twoFactorEnabled !== undefined) {
      validatedUpdates.twoFactorEnabled = Boolean(updates.twoFactorEnabled);
    }

    return validatedUpdates;
  }

  private sanitizeInput(input: string): string {
    return input.trim().replace(/[<>]/g, '');
  }
}

export const userService = new UserService();
