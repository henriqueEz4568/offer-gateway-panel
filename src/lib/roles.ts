import type { User, UserRole } from "./types";

const TENANT_MANAGERS: UserRole[] = ["super_admin", "tenant_admin"];

export function isSuperAdmin(user: User | null | undefined): boolean {
  return user?.role === "super_admin";
}

export function canManageTenant(user: User | null | undefined): boolean {
  return Boolean(user && user.status === "active" && TENANT_MANAGERS.includes(user.role));
}
