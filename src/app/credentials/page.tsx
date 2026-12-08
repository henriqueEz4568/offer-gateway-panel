"use client";

import { KeyRound, MoreHorizontal, Plus, Power, PowerOff, Trash2 } from "lucide-react";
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
import { Input, Select } from "@/components/ui/input";
import { ConfirmationModal, Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toaster";
import { useI18n } from "@/i18n/provider";
import { credentialsApi } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { canManageTenant } from "@/lib/roles";
import { getCredentialState } from "@/lib/status";
import type { Credential, ProviderType } from "@/lib/types";
import {
  credentialFields,
  formatApiError,
  pickCredentials,
  validateCredentials,
} from "@/lib/validation";

const providers: ProviderType[] = [
  "telegram",
  "discord",
  "shopee",
  "openai",
  "evolution",
];

export default function CredentialsPage() {
  const { locale, t } = useI18n();
  const user = useCurrentUser();
  const canManage = canManageTenant(user);
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [credentialToDelete, setCredentialToDelete] = useState<Credential | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    credentialsApi
      .list()
      .then(setCredentials)
      .catch((err) => {
        toast.error(t.credentials.loadError, {
          description: formatApiError(err, t.validation.apiFallback),
        });
      })
      .finally(() => setLoading(false));
    // Initial load only; later changes update the list locally.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleToggle(credential: Credential) {
    setUpdatingId(credential.id);

    try {
      const updated = await credentialsApi.update(credential.id, {
        is_active: !credential.isActive,
      });
      setCredentials((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      toast.success(
        updated.isActive
          ? t.credentials.activated(updated.label)
          : t.credentials.deactivated(updated.label),
      );
    } catch (err) {
      toast.error(t.credentials.toggleError, {
        description: formatApiError(err, t.validation.apiFallback),
      });
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDelete() {
    if (!credentialToDelete) return;

    setDeleting(true);

    try {
      await credentialsApi.delete(credentialToDelete.id);
      setCredentials((current) =>
        current.filter((item) => item.id !== credentialToDelete.id),
      );
      toast.success(t.credentials.deleted(credentialToDelete.label));
      setCredentialToDelete(null);
    } catch (err) {
      toast.error(t.credentials.deleteError, {
        description: formatApiError(err, t.validation.apiFallback),
      });
    } finally {
      setDeleting(false);
    }
  }

  const columns: DataTableColumn<Credential>[] = [
    {
      header: t.credentials.label,
      accessor: (credential) => (
        <span className="font-medium">{credential.label}</span>
      ),
    },
    {
      header: t.credentials.provider,
      accessor: (credential) => t.credentials.providers[credential.provider],
    },
    {
      header: t.credentials.baseUrl,
      accessor: (credential) => (
        <span className="break-all text-xs text-muted-foreground">
          {credential.baseUrl ?? "—"}
        </span>
      ),
    },
    {
      header: t.common.status,
      accessor: (credential) => {
        const display = getCredentialState(credential.isActive, t.status.credential);
        return <Badge variant={display.variant}>{display.label}</Badge>;
      },
    },
    {
      header: t.common.updated,
      accessor: (credential) => (
        <span className="text-xs text-muted-foreground">
          {formatDateTime(credential.modified, locale)}
        </span>
      ),
    },
  ];

  if (canManage) {
    columns.push({
      header: t.common.actions,
      className: "text-right",
      accessor: (credential) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              aria-label={t.credentials.actionsAria(credential.label)}
              disabled={updatingId === credential.id}
              size="icon-sm"
              variant="ghost"
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => void handleToggle(credential)}>
              {credential.isActive ? <PowerOff aria-hidden /> : <Power aria-hidden />}
              {credential.isActive ? t.credentials.deactivate : t.credentials.activate}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => setCredentialToDelete(credential)}
              variant="destructive"
            >
              <Trash2 aria-hidden />
              {t.credentials.delete}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    });
  }

  return (
    <>
      <PageHeader
        actions={
          canManage ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden />
              {t.credentials.newCredential}
            </Button>
          ) : undefined
        }
        description={t.credentials.description}
        title={t.credentials.title}
      />

      {user && !canManage ? <Alert>{t.common.readOnly}</Alert> : null}

      <DataTable
        columns={columns}
        data={credentials}
        emptyState={
          <EmptyState
            action={
              canManage ? (
                <Button onClick={() => setCreateOpen(true)} size="sm">
                  <Plus aria-hidden />
                  {t.credentials.newCredential}
                </Button>
              ) : undefined
            }
            description={t.credentials.emptyDescription}
            icon={KeyRound}
            title={t.credentials.emptyTitle}
          />
        }
        getRowKey={(credential) => credential.id}
        loading={loading}
        loadingLabel={t.credentials.loadingCredentials}
      />

      <CreateCredentialModal
        onCreated={(created) => {
          setCreateOpen(false);
          setCredentials((current) => [created, ...current]);
        }}
        onOpenChange={setCreateOpen}
        open={createOpen}
      />

      <ConfirmationModal
        confirmLabel={t.credentials.delete}
        description={
          credentialToDelete
            ? t.credentials.deleteConfirm(credentialToDelete.label)
            : ""
        }
        loading={deleting}
        onCancel={() => setCredentialToDelete(null)}
        onConfirm={() => void handleDelete()}
        open={Boolean(credentialToDelete)}
        title={t.credentials.deleteTitle}
      />
    </>
  );
}

function CreateCredentialModal({
  onCreated,
  onOpenChange,
  open,
}: {
  onCreated: (credential: Credential) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const { t } = useI18n();
  const [provider, setProvider] = useState<ProviderType>("telegram");
  const [label, setLabel] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function reset() {
    setLabel("");
    setBaseUrl("");
    setValues({});
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const validationError = validateCredentials(provider, values, t.validation);
    setError(validationError);

    if (validationError) return;

    setSubmitting(true);

    try {
      const created = await credentialsApi.create({
        provider,
        label: label.trim() || undefined,
        credentials: pickCredentials(provider, values),
        base_url: baseUrl.trim() || undefined,
      });
      toast.success(t.credentials.created(created.label));
      reset();
      onCreated(created);
    } catch (err) {
      toast.error(t.credentials.createError, {
        description: formatApiError(err, t.validation.apiFallback),
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      description={t.credentials.description}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) reset();
        onOpenChange(nextOpen);
      }}
      open={open}
      title={t.credentials.createTitle}
    >
      <form className="grid gap-4" noValidate onSubmit={handleSubmit}>
        <Select
          label={t.credentials.provider}
          onValueChange={(value) => {
            setProvider(value as ProviderType);
            setValues({});
            setError(null);
          }}
          options={providers.map((value) => ({
            label: t.credentials.providers[value],
            value,
          }))}
          value={provider}
        />
        <Input
          label={t.credentials.label}
          onChange={(event) => setLabel(event.target.value)}
          placeholder={t.credentials.labelPlaceholder}
          value={label}
        />
        {credentialFields[provider].fields.map((field) => (
          <Input
            autoComplete="off"
            key={`${provider}-${field}`}
            label={
              t.credentials.fields[field as keyof typeof t.credentials.fields] ??
              field
            }
            onChange={(event) =>
              setValues((current) => ({ ...current, [field]: event.target.value }))
            }
            type={field === "webhookUrl" ? "url" : "password"}
            value={values[field] ?? ""}
          />
        ))}
        {error ? <Alert tone="error">{error}</Alert> : null}
        <Input
          hint={t.credentials.baseUrlHint}
          label={t.credentials.baseUrl}
          onChange={(event) => setBaseUrl(event.target.value)}
          placeholder="https://"
          type="url"
          value={baseUrl}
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
            {submitting ? t.credentials.creating : t.credentials.create}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
