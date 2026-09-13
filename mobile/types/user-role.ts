export const USER_ROLES = ['farmer', 'shopkeeper', 'admin'] as const;

export type UserRole = (typeof USER_ROLES)[number];

export function getUserRole(value: unknown): UserRole {
  return typeof value === 'string' && USER_ROLES.includes(value as UserRole)
    ? value as UserRole
    : 'farmer';
}
