/* eslint-disable no-unused-vars */
export const UserRole = {
  GUEST: 'guest',
  MEMBER: 'member',
  ADMIN: 'admin',
  SUPER_ADMIN: 'super_admin',
} as const;

export type UserRole = typeof UserRole[keyof typeof UserRole];
