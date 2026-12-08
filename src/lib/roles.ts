import type { User, UserRole } from "./types";

/** Papéis que podem alterar credenciais e grupos de envio do tenant. */
const TENANT_MANAGERS: UserRole[] = ["super_admin", "tenant_admin"];

export function isSuperAdmin(user: User | null | undefined): boolean {
  return user?.role === "super_admin";
}

/** `tenant_member` só lê; os demais podem criar, alterar e excluir. */
export function canManageTenant(user: User | null | undefined): boolean {
  return Boolean(user && user.status === "active" && TENANT_MANAGERS.includes(user.role));
}
