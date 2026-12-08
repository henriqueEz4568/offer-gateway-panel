"use client";

import {
  Filter,
  MoreHorizontal,
  Plus,
  Power,
  PowerOff,
  Save,
  Trash2,
  Users,
} from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { useCurrentUser } from "@/components/current-user";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/card";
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
import { credentialsApi, groupsApi, offerGroupsApi } from "@/lib/api";
import { canManageTenant } from "@/lib/roles";
import { getGroupState } from "@/lib/status";
import type {
  ChannelType,
  Credential,
  EvolutionGroup,
  OfferGroup,
} from "@/lib/types";
import { formatApiError, required } from "@/lib/validation";

type GroupSource = "database" | "evolution";
type ChannelFilter = ChannelType | "all";
type GroupRow = EvolutionGroup | OfferGroup;
type BotChannel = Exclude<ChannelType, "whatsapp">;

function isOfferGroup(group: GroupRow): group is OfferGroup {
  return "externalId" in group;
}

/** Instância (WhatsApp) ou credencial (Telegram/Discord) usada no envio. */
function sentVia(group: OfferGroup) {
  return group.instance?.name ?? group.credential?.label ?? "—";
}

export default function GroupsPage() {
  const { t } = useI18n();
  const user = useCurrentUser();
  const canManage = canManageTenant(user);
  const sourceOptions = [
    { label: t.common.sourceDatabase, value: "database" },
    { label: t.common.sourceEvolution, value: "evolution" },
  ];
  const channelOptions = [
    { label: t.common.all, value: "all" },
    { label: t.status.channel.whatsapp, value: "whatsapp" },
    { label: t.status.channel.telegram, value: "telegram" },
    { label: t.status.channel.discord, value: "discord" },
  ];
  const yesNoOptions = [
    { label: t.common.no, value: "false" },
    { label: t.common.yes, value: "true" },
  ];
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [source, setSource] = useState<GroupSource>("database");
  // Source of the rows currently displayed (the filter may change before submit).
  const [loadedSource, setLoadedSource] = useState<GroupSource>("database");
  const [channel, setChannel] = useState<ChannelFilter>("all");
  const [instanceName, setInstanceName] = useState("");
  const [search, setSearch] = useState("");
  const [enableOnSave, setEnableOnSave] = useState(false);
  const [loading, setLoading] = useState(true);
  const [linkingGroupId, setLinkingGroupId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [groupToDelete, setGroupToDelete] = useState<OfferGroup | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  /** Async part only: state is updated in callbacks once the request settles. */
  function fetchGroups(sourceToLoad: GroupSource) {
    const request: Promise<GroupRow[]> =
      sourceToLoad === "evolution"
        ? groupsApi.listEvolution({
            instance_name: instanceName.trim() || undefined,
            search: search.trim() || undefined,
          })
        : offerGroupsApi.list({
            channel: channel === "all" ? undefined : channel,
          });

    return request
      .then((data) => {
        setGroups(data);
        setLoadedSource(sourceToLoad);
      })
      .catch((err) => {
        toast.error(t.groups.loadError, {
          description: formatApiError(err, t.validation.apiFallback),
        });
      })
      .finally(() => setLoading(false));
  }

  function loadGroups(sourceToLoad = source) {
    setLoading(true);
    void fetchGroups(sourceToLoad);
  }

  useEffect(() => {
    // Initial load only (state starts as loading); later loads come from the form.
    void fetchGroups("database");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleFilter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    loadGroups();
  }

  function showSavedGroup(saved: OfferGroup) {
    setSource("database");
    setLoadedSource("database");
    setGroups((current) => {
      const savedGroups = current.filter(isOfferGroup);
      const exists = savedGroups.some((item) => item.id === saved.id);

      return exists
        ? savedGroups.map((item) => (item.id === saved.id ? saved : item))
        : [saved, ...savedGroups];
    });
  }

  async function handleLink(group: EvolutionGroup) {
    setLinkingGroupId(group.id);

    try {
      const linked = await groupsApi.link(group.id, {
        instance_name: instanceName.trim() || undefined,
        is_enabled: enableOnSave,
      });
      showSavedGroup(linked);
      toast.success(t.groups.saved(linked.name));
    } catch (err) {
      toast.error(t.groups.saveError, {
        description: formatApiError(err, t.validation.apiFallback),
      });
    } finally {
      setLinkingGroupId(null);
    }
  }

  async function handleToggle(group: OfferGroup) {
    setUpdatingId(group.id);

    try {
      const updated = await offerGroupsApi.update(group.id, {
        is_enabled: !group.isEnabled,
      });
      setGroups((current) =>
        current.map((item) =>
          isOfferGroup(item) && item.id === updated.id ? updated : item,
        ),
      );
      toast.success(
        updated.isEnabled
          ? t.groups.enabledToast(updated.name)
          : t.groups.disabledToast(updated.name),
      );
    } catch (err) {
      toast.error(t.groups.toggleError, {
        description: formatApiError(err, t.validation.apiFallback),
      });
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDelete() {
    if (!groupToDelete) return;

    setDeleting(true);

    try {
      await offerGroupsApi.delete(groupToDelete.id);
      setGroups((current) =>
        current.filter(
          (item) => !(isOfferGroup(item) && item.id === groupToDelete.id),
        ),
      );
      toast.success(t.groups.deleted(groupToDelete.name));
      setGroupToDelete(null);
    } catch (err) {
      toast.error(t.groups.deleteError, {
        description: formatApiError(err, t.validation.apiFallback),
      });
    } finally {
      setDeleting(false);
    }
  }

  const databaseColumns: DataTableColumn<GroupRow>[] = [
    {
      header: t.common.name,
      accessor: (group) => <span className="font-medium">{group.name}</span>,
    },
    {
      header: t.groups.channel,
      accessor: (group) =>
        isOfferGroup(group) ? t.status.channel[group.channel] : "—",
    },
    {
      header: t.groups.providerId,
      accessor: (group) => (
        <span className="font-mono text-xs text-muted-foreground">
          {isOfferGroup(group) ? group.externalId : group.id}
        </span>
      ),
    },
    {
      header: t.groups.sentVia,
      accessor: (group) => (isOfferGroup(group) ? sentVia(group) : "—"),
    },
    {
      header: t.common.status,
      accessor: (group) => {
        if (!isOfferGroup(group)) return "—";
        const display = getGroupState(group.isEnabled, t.status.group);
        return <Badge variant={display.variant}>{display.label}</Badge>;
      },
    },
  ];

  if (canManage) {
    databaseColumns.push({
      header: t.common.actions,
      className: "text-right",
      accessor: (group) =>
        isOfferGroup(group) ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                aria-label={t.groups.actionsAria(group.name)}
                disabled={updatingId === group.id}
                size="icon-sm"
                variant="ghost"
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => void handleToggle(group)}>
                {group.isEnabled ? <PowerOff aria-hidden /> : <Power aria-hidden />}
                {group.isEnabled ? t.groups.disable : t.groups.enable}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => setGroupToDelete(group)}
                variant="destructive"
              >
                <Trash2 aria-hidden />
                {t.groups.delete}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null,
    });
  }

  const evolutionColumns: DataTableColumn<GroupRow>[] = [
    {
      header: t.common.name,
      accessor: (group) => <span className="font-medium">{group.name}</span>,
    },
    {
      header: t.common.externalId,
      accessor: (group) => (
        <span className="font-mono text-xs text-muted-foreground">{group.id}</span>
      ),
    },
    {
      header: t.groups.subject,
      accessor: (group) => (isOfferGroup(group) ? "—" : group.subject),
    },
  ];

  if (canManage) {
    evolutionColumns.push({
      header: t.common.action,
      className: "text-right",
      accessor: (group) =>
        isOfferGroup(group) ? null : (
          <Button
            aria-label={t.groups.saveAria(group.name)}
            disabled={linkingGroupId === group.id}
            onClick={() => void handleLink(group)}
            size="sm"
            variant="secondary"
          >
            <Save aria-hidden />
            {linkingGroupId === group.id ? t.common.saving : t.common.save}
          </Button>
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
              {t.groups.newGroup}
            </Button>
          ) : undefined
        }
        description={t.groups.description}
        title={t.groups.title}
      />

      {user && !canManage ? <Alert>{t.common.readOnly}</Alert> : null}

      <Card>
        <form
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto]"
          onSubmit={handleFilter}
        >
          <Select
            label={t.common.source}
            onValueChange={(value) => setSource(value as GroupSource)}
            options={sourceOptions}
            value={source}
          />
          <Select
            disabled={source !== "database"}
            label={t.groups.channel}
            onValueChange={(value) => setChannel(value as ChannelFilter)}
            options={channelOptions}
            value={channel}
          />
          <Input
            disabled={source !== "evolution"}
            hint={source !== "evolution" ? t.groups.evolutionOnly : undefined}
            label={t.common.instance}
            onChange={(event) => setInstanceName(event.target.value)}
            placeholder={t.instances.namePlaceholder}
            value={instanceName}
          />
          <Input
            disabled={source !== "evolution"}
            label={t.common.search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t.groups.searchPlaceholder}
            type="search"
            value={search}
          />
          <Select
            disabled={source !== "evolution" || !canManage}
            label={t.groups.enableOnSave}
            onValueChange={(value) => setEnableOnSave(value === "true")}
            options={yesNoOptions}
            value={String(enableOnSave)}
          />
          <div className="flex items-start sm:col-span-2 lg:col-span-1 lg:pt-6">
            <Button className="w-full lg:w-auto" disabled={loading} type="submit">
              <Filter aria-hidden />
              {loading ? t.common.filtering : t.common.filter}
            </Button>
          </div>
        </form>
      </Card>

      <DataTable
        columns={loadedSource === "database" ? databaseColumns : evolutionColumns}
        data={groups}
        emptyState={
          <EmptyState
            action={
              loadedSource === "database" ? (
                <Button
                  onClick={() => {
                    setSource("evolution");
                    loadGroups("evolution");
                  }}
                  size="sm"
                  variant="secondary"
                >
                  {t.groups.searchEvolution}
                </Button>
              ) : undefined
            }
            description={
              loadedSource === "database"
                ? t.groups.emptyDatabase
                : t.groups.emptyEvolution
            }
            icon={Users}
            title={t.groups.emptyTitle}
          />
        }
        getRowKey={(group, index) =>
          String(group.id ?? group.name ?? index)
        }
        loading={loading}
        loadingLabel={t.groups.loadingGroups}
      />

      <CreateGroupModal
        onCreated={(created) => {
          setCreateOpen(false);
          showSavedGroup(created);
        }}
        onOpenChange={setCreateOpen}
        open={createOpen}
      />

      <ConfirmationModal
        confirmLabel={t.groups.delete}
        description={groupToDelete ? t.groups.deleteConfirm(groupToDelete.name) : ""}
        loading={deleting}
        onCancel={() => setGroupToDelete(null)}
        onConfirm={() => void handleDelete()}
        open={Boolean(groupToDelete)}
        title={t.groups.deleteTitle}
      />
    </>
  );
}

/** Cria um destino de Telegram ou Discord ligado a uma credencial do tenant. */
function CreateGroupModal({
  onCreated,
  onOpenChange,
  open,
}: {
  onCreated: (group: OfferGroup) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const { t } = useI18n();
  const [channel, setChannel] = useState<BotChannel>("telegram");
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [credentialId, setCredentialId] = useState("");
  const [externalId, setExternalId] = useState("");
  const [name, setName] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;

    let active = true;
    credentialsApi
      .list({ is_active: true })
      .then((data) => {
        if (active) setCredentials(data);
      })
      .catch((err) => {
        toast.error(t.credentials.loadError, {
          description: formatApiError(err, t.validation.apiFallback),
        });
      });

    return () => {
      active = false;
    };
  }, [open, t]);

  const channelCredentials = credentials.filter(
    (credential) => credential.provider === channel,
  );

  function reset() {
    setCredentialId("");
    setExternalId("");
    setName("");
    setEnabled(false);
    setErrors({});
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextErrors = {
      credentialId: credentialId ? null : t.validation.required(t.groups.credential),
      externalId: required(externalId, t.groups.externalIdLabel, t.validation),
      name: required(name, t.common.name, t.validation),
    };
    setErrors(nextErrors);

    if (Object.values(nextErrors).some(Boolean)) return;

    setSubmitting(true);

    try {
      const created = await offerGroupsApi.create({
        channel,
        credential_id: credentialId,
        external_id: externalId.trim(),
        name: name.trim(),
        is_enabled: enabled,
      });
      toast.success(t.groups.created(created.name));
      reset();
      onCreated(created);
    } catch (err) {
      toast.error(t.groups.createError, {
        description: formatApiError(err, t.validation.apiFallback),
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      description={t.groups.createDescription}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) reset();
        onOpenChange(nextOpen);
      }}
      open={open}
      title={t.groups.createTitle}
    >
      <form className="grid gap-4" noValidate onSubmit={handleSubmit}>
        <Select
          label={t.groups.channel}
          onValueChange={(value) => {
            setChannel(value as BotChannel);
            setCredentialId("");
          }}
          options={[
            { label: t.status.channel.telegram, value: "telegram" },
            { label: t.status.channel.discord, value: "discord" },
          ]}
          value={channel}
        />
        {channelCredentials.length ? (
          <Select
            error={errors.credentialId}
            label={t.groups.credential}
            onValueChange={setCredentialId}
            options={channelCredentials.map((credential) => ({
              label: credential.label,
              value: credential.id,
            }))}
            value={credentialId}
          />
        ) : (
          <Alert>{t.groups.noCredentials}</Alert>
        )}
        <Input
          error={errors.externalId}
          hint={t.groups.externalIdHint}
          label={t.groups.externalIdLabel}
          onChange={(event) => setExternalId(event.target.value)}
          placeholder="-1001234567890"
          value={externalId}
        />
        <Input
          error={errors.name}
          label={t.common.name}
          onChange={(event) => setName(event.target.value)}
          value={name}
        />
        <Select
          label={t.groups.enableOnSave}
          onValueChange={(value) => setEnabled(value === "true")}
          options={[
            { label: t.common.no, value: "false" },
            { label: t.common.yes, value: "true" },
          ]}
          value={String(enabled)}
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
          <Button
            disabled={submitting || !channelCredentials.length}
            type="submit"
          >
            {submitting ? t.groups.creating : t.groups.create}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
