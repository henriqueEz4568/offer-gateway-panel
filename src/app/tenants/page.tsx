"use client";

import { Building2, MoreHorizontal, Pause, Play, Plus, Trash2 } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { useCurrentUser } from "@/components/current-user";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { ConfirmationModal, Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toaster";
import { useI18n } from "@/i18n/provider";
import { tenantsApi } from "@/lib/api";
import { isSuperAdmin } from "@/lib/roles";
import { getTenantStatus } from "@/lib/status";
import type { Tenant } from "@/lib/types";
import { formatApiError, required, validateSlug } from "@/lib/validation";

/** O tenant padrão e o do próprio usuário não podem ser excluídos (a API recusa). */
function canDelete(tenant: Tenant, currentTenantId?: string) {
  return tenant.slug !== "default" && tenant.id !== currentTenantId;
}

export default function TenantsPage() {
  const { t } = useI18n();
  const user = useCurrentUser();
  const allowed = isSuperAdmin(user);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [tenantToDelete, setTenantToDelete] = useState<Tenant | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    if (!allowed) return;

    tenantsApi
      .list({ limit: 100 })
      .then(setTenants)
      .catch((err) => {
        toast.error(t.tenants.loadError, {
          description: formatApiError(err, t.validation.apiFallback),
        });
      })
      .finally(() => setLoading(false));
    // Loads once the user is known to be a super admin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed]);

  async function handleToggle(tenant: Tenant) {
    setUpdatingId(tenant.id);

    try {
      const updated = await tenantsApi.update(tenant.id, {
        status: tenant.status === "active" ? "suspended" : "active",
      });
      setTenants((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      toast.success(
        updated.status === "active"
          ? t.tenants.activated(updated.name)
          : t.tenants.suspended(updated.name),
      );
    } catch (err) {
      toast.error(t.tenants.updateError, {
        description: formatApiError(err, t.validation.apiFallback),
      });
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDelete() {
    if (!tenantToDelete) return;

    setDeleting(true);

    try {
      await tenantsApi.delete(tenantToDelete.id);
      setTenants((current) =>
        current.filter((item) => item.id !== tenantToDelete.id),
      );
      toast.success(t.tenants.deleted(tenantToDelete.name));
      setTenantToDelete(null);
    } catch (err) {
      toast.error(t.tenants.deleteError, {
        description: formatApiError(err, t.validation.apiFallback),
      });
    } finally {
      setDeleting(false);
    }
  }

  if (user && !allowed) {
    return (
      <>
        <PageHeader description={t.tenants.description} title={t.tenants.title} />
        <Alert tone="error">{t.tenants.forbidden}</Alert>
      </>
    );
  }

  const columns: DataTableColumn<Tenant>[] = [
    {
      header: t.common.name,
      accessor: (tenant) => <span className="font-medium">{tenant.name}</span>,
    },
    {
      header: t.tenants.slug,
      accessor: (tenant) => (
        <span className="font-mono text-xs text-muted-foreground">{tenant.slug}</span>
      ),
    },
    {
      header: t.tenants.plan,
      accessor: (tenant) => tenant.plan ?? "—",
    },
    {
      header: t.common.status,
      accessor: (tenant) => {
        const display = getTenantStatus(tenant.status, t.status.tenant);
        return <Badge variant={display.variant}>{display.label}</Badge>;
      },
    },
    {
      header: t.common.actions,
      className: "text-right",
      accessor: (tenant) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              aria-label={t.tenants.actionsAria(tenant.name)}
              disabled={updatingId === tenant.id}
              size="icon-sm"
              variant="ghost"
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => void handleToggle(tenant)}>
              {tenant.status === "active" ? <Pause aria-hidden /> : <Play aria-hidden />}
              {tenant.status === "active" ? t.tenants.suspend : t.tenants.activate}
            </DropdownMenuItem>
            {canDelete(tenant, user?.tenant.id) ? (
              <DropdownMenuItem
                onSelect={() => setTenantToDelete(tenant)}
                variant="destructive"
              >
                <Trash2 aria-hidden />
                {t.tenants.delete}
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus aria-hidden />
            {t.tenants.newTenant}
          </Button>
        }
        description={t.tenants.description}
        title={t.tenants.title}
      />

      <DataTable
        columns={columns}
        data={tenants}
        emptyState={
          <EmptyState
            description={t.tenants.emptyDescription}
            icon={Building2}
            title={t.tenants.emptyTitle}
          />
        }
        getRowKey={(tenant) => tenant.id}
        loading={loading}
        loadingLabel={t.tenants.loadingTenants}
      />

      <CreateTenantModal
        onCreated={(created) => {
          setCreateOpen(false);
          setTenants((current) => [...current, created]);
        }}
        onOpenChange={setCreateOpen}
        open={createOpen}
      />

      <ConfirmationModal
        confirmLabel={t.tenants.delete}
        description={tenantToDelete ? t.tenants.deleteConfirm(tenantToDelete.name) : ""}
        loading={deleting}
        onCancel={() => setTenantToDelete(null)}
        onConfirm={() => void handleDelete()}
        open={Boolean(tenantToDelete)}
        title={t.tenants.deleteTitle}
      />
    </>
  );
}

function CreateTenantModal({
  onCreated,
  onOpenChange,
  open,
}: {
  onCreated: (tenant: Tenant) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [plan, setPlan] = useState("");
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [submitting, setSubmitting] = useState(false);

  function reset() {
    setName("");
    setSlug("");
    setPlan("");
    setErrors({});
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextErrors = {
      name: required(name, t.common.name, t.validation),
      slug: validateSlug(slug, t.validation),
    };
    setErrors(nextErrors);

    if (Object.values(nextErrors).some(Boolean)) return;

    setSubmitting(true);

    try {
      const created = await tenantsApi.create({
        name: name.trim(),
        slug: slug.trim(),
        plan: plan.trim() || undefined,
      });
      toast.success(t.tenants.created(created.name));
      reset();
      onCreated(created);
    } catch (err) {
      toast.error(t.tenants.createError, {
        description: formatApiError(err, t.validation.apiFallback),
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      onOpenChange={(nextOpen) => {
        if (!nextOpen) reset();
        onOpenChange(nextOpen);
      }}
      open={open}
      title={t.tenants.createTitle}
    >
      <form className="grid gap-4" noValidate onSubmit={handleSubmit}>
        <Input
          error={errors.name}
          label={t.common.name}
          onChange={(event) => setName(event.target.value)}
          value={name}
        />
        <Input
          error={errors.slug}
          hint={t.tenants.slugHint}
          label={t.tenants.slug}
          onChange={(event) => setSlug(event.target.value.toLowerCase())}
          placeholder="minha-loja"
          value={slug}
        />
        <Input
          label={t.tenants.plan}
          onChange={(event) => setPlan(event.target.value)}
          placeholder={t.tenants.planPlaceholder}
          value={plan}
        />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            disabled={submitting}
            onClick={() => onOpenChange(false)}
            type="button"
            variant="secondary"
          >
            {t.common.cancel}
          </Button>
          <Button disabled={submitting} type="submit">
            {submitting ? t.tenants.creating : t.tenants.create}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
