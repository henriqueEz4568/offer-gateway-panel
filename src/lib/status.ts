import type { BadgeVariant } from "@/components/ui/badge";
import type { Dictionary } from "@/i18n/dictionaries";
import type { TenantStatus } from "./types";

type StatusDisplay = { label: string; variant: BadgeVariant };
type StatusLabels = Dictionary["status"];

const instanceVariants: Record<string, BadgeVariant> = {
  open: "success",
  connecting: "warning",
  close: "destructive",
};

export function getInstanceStatus(
  status: string | undefined,
  labels: StatusLabels["instance"],
): StatusDisplay {
  if (!status) return { label: labels.unknown, variant: "neutral" };

  const variant = instanceVariants[status];
  return variant
    ? { label: labels[status as keyof typeof labels], variant }
    : { label: status, variant: "info" };
}

/** Grupo de envio ligado ou desligado (`isEnabled`). */
export function getGroupState(
  isEnabled: boolean,
  labels: StatusLabels["group"],
): StatusDisplay {
  return isEnabled
    ? { label: labels.enabled, variant: "success" }
    : { label: labels.disabled, variant: "neutral" };
}

/** Credencial ativa ou inativa (`isActive`). */
export function getCredentialState(
  isActive: boolean,
  labels: StatusLabels["credential"],
): StatusDisplay {
  return isActive
    ? { label: labels.active, variant: "success" }
    : { label: labels.inactive, variant: "neutral" };
}

export const tenantStatuses: TenantStatus[] = ["active", "pending", "suspended"];

const tenantStatusVariants: Record<TenantStatus, BadgeVariant> = {
  active: "success",
  pending: "warning",
  suspended: "destructive",
};

export function getTenantStatus(
  status: TenantStatus,
  labels: StatusLabels["tenant"],
): StatusDisplay {
  return {
    label: labels[status] ?? status,
    variant: tenantStatusVariants[status] ?? "info",
  };
}

export function getOfferStatus(
  active: boolean,
  labels: StatusLabels["offer"],
): StatusDisplay {
  return active
    ? { label: labels.active, variant: "success" }
    : { label: labels.inactive, variant: "neutral" };
}
