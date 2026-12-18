"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import DeleteModal from "@/app/components/delete-modal";
import { EmptyState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { useNotifications } from "@/app/components/notifications";
import { useTranslation } from "@/app/lib/use-translation";
import { apiGet, apiSend, errorMessage } from "@/app/cluster/_shared/api";
import { CollectionTable, type CollectionColumn } from "@/app/cluster/_shared/collection-table";
import { FormModal } from "@/app/cluster/_shared/form-modal";
import { FIREWALL_NAME_PATTERN, FIREWALL_PATHS, type FirewallAlias } from "../_components/firewall-model";

type Dialog = { kind: "create" } | { kind: "edit"; alias: FirewallAlias } | { kind: "delete"; aliases: FirewallAlias[] };

function AliasModal({ alias, onDismiss, onSaved }: { alias: FirewallAlias | null; onDismiss: () => void; onSaved: (message: string) => void }) {
  const { t } = useTranslation();
  const editing = !!alias;
  const [name, setName] = useState(alias?.name ?? "");
  const [cidr, setCidr] = useState(alias?.cidr ?? "");
  const [comment, setComment] = useState(alias?.comment ?? "");
  const [errors, setErrors] = useState<{ name?: string; cidr?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const trimmedName = name.trim();
    const trimmedCidr = cidr.trim();
    const nextErrors: { name?: string; cidr?: string } = {};
    if (!editing && !trimmedName) nextErrors.name = t("firewall.aliasNameRequired");
    else if (!editing && !FIREWALL_NAME_PATTERN.test(trimmedName)) nextErrors.name = t("firewall.common.nameInvalid");
    if (!trimmedCidr) nextErrors.cidr = t("firewall.aliasCidrRequired");
    setErrors(nextErrors);
    if (nextErrors.name || nextErrors.cidr) return;

    const params = new URLSearchParams();
    if (!editing) params.set("name", trimmedName);
    params.set("cidr", trimmedCidr);
    params.set("comment", comment.trim());
    const target = alias?.name ?? trimmedName;
    setSaving(true);
    setSubmitError(null);
    try {
      if (editing) {
        await apiSend(FIREWALL_PATHS.alias(target), "PUT", params);
        onSaved(formatMessage(t("firewall.aliasUpdated"), { name: target }));
      } else {
        await apiSend(FIREWALL_PATHS.aliases, "POST", params);
        onSaved(formatMessage(t("firewall.aliasCreated"), { name: target }));
      }
    } catch (error) {
      setSubmitError(errorMessage(error, editing ? t("firewall.updateAliasFailed") : t("firewall.createAliasFailed")));
      setSaving(false);
    }
  };

  return (
    <FormModal
      header={editing ? t("firewall.editAliasModalTitle") : t("firewall.createAliasModalTitle")}
      submitLabel={editing ? t("firewall.common.saveChanges") : t("firewall.createAlias")}
      onSubmit={() => void submit()}
      onDismiss={onDismiss}
      submitting={saving}
      errorText={submitError}
    >
      <SpaceBetween size="m">
        <FormField label={t("common.name")} constraintText={editing ? undefined : t("firewall.common.nameConstraint")} errorText={errors.name}>
          <Input value={name} readOnly={editing} placeholder={t("firewall.aliasNamePlaceholder")} onChange={({ detail }) => { setName(detail.value); setErrors((current) => ({ ...current, name: undefined })); }} />
        </FormField>
        <FormField label={t("firewall.aliases.address")} description={t("firewall.aliases.addressDescription")} errorText={errors.cidr}>
          <Input value={cidr} placeholder={t("firewall.aliasCidrPlaceholder")} onChange={({ detail }) => { setCidr(detail.value); setErrors((current) => ({ ...current, cidr: undefined })); }} />
        </FormField>
        <FormField label={t("firewall.common.descriptionOptional")}>
          <Textarea value={comment} rows={2} placeholder={t("firewall.aliasCommentPlaceholder")} onChange={({ detail }) => setComment(detail.value)} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}

export default function AliasesPage() {
  const { t } = useTranslation();
  const { addSuccess, addError } = useNotifications();
  const [aliases, setAliases] = useState<FirewallAlias[]>([]);
  const [selected, setSelected] = useState<FirewallAlias[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [deleting, setDeleting] = useState(false);
  usePageHelp("firewall.aliases");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const next = ((await apiGet<FirewallAlias[]>(FIREWALL_PATHS.aliases)) ?? []).slice().sort((a, b) => a.name.localeCompare(b.name));
      setAliases(next);
      setSelected((current) => current.flatMap((item) => next.filter((alias) => alias.name === item.name)));
      setError(null);
    } catch (loadError) {
      setError(errorMessage(loadError, t("firewall.failedToLoadAliases")));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load from the Proxmox VE API; state updates when the request settles.
    void load();
  }, [load]);

  const deleteAliases = useCallback(async (targets: FirewallAlias[]) => {
    setDeleting(true);
    const failures: string[] = [];
    for (const target of targets) {
      try {
        await apiSend(FIREWALL_PATHS.alias(target.name), "DELETE", new URLSearchParams());
        addSuccess(formatMessage(t("firewall.aliasDeleted"), { name: target.name }));
      } catch (deleteError) {
        failures.push(`${target.name}: ${errorMessage(deleteError, t("firewall.deleteAliasFailed"))}`);
      }
    }
    if (failures.length) addError(failures.join("; "));
    setSelected([]);
    setDeleting(false);
    setDialog(null);
    await load();
  }, [addError, addSuccess, load, t]);

  const columns = useMemo<CollectionColumn<FirewallAlias>[]>(() => [
    { id: "name", header: t("common.name"), cell: (alias) => alias.name, sortingField: "name", isRowHeader: true, alwaysVisible: true },
    {
      id: "cidr",
      header: t("firewall.aliases.address"),
      cell: (alias) => <CopyToClipboard variant="inline" textToCopy={alias.cidr} copyButtonAriaLabel={t("firewall.common.copy")} copySuccessText={t("firewall.common.copied")} copyErrorText={t("firewall.common.copyFailed")} />,
      sortingField: "cidr",
    },
    { id: "comment", header: t("firewall.common.description"), cell: (alias) => valueOrDash(alias.comment), sortingField: "comment" },
  ], [t]);

  const single = selected.length === 1 ? selected[0] : null;

  return (
    <SpaceBetween size="m">
      {error ? (
        <Alert type="error" header={t("firewall.failedToLoadAliases")} action={<Button onClick={() => void load()}>{t("common.retry")}</Button>}>
          {error}
        </Alert>
      ) : null}
      <CollectionTable<FirewallAlias>
        items={aliases}
        columns={columns}
        trackBy={(item) => item.name}
        itemLabel={(item) => item.name}
        loading={loading && !aliases.length}
        loadingText={t("firewall.loadingAliases")}
        preferencesKey="firewall-aliases"
        pageSizeLabel={t("firewall.aliases.pageSizeLabel")}
        title={t("firewall.aliases.pageTitle")}
        description={t("firewall.aliases.pageDescription")}
        info={<InfoLink helpId="firewall.aliases" />}
        filteringPlaceholder={t("firewall.findAliases")}
        selectionType="multi"
        selectedItems={selected}
        onSelectionChange={setSelected}
        empty={
          <EmptyState
            title={t("firewall.noAliases")}
            description={t("firewall.aliases.emptyDescription")}
            action={<Button onClick={() => setDialog({ kind: "create" })}>{t("firewall.createAlias")}</Button>}
          />
        }
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" ariaLabel={t("firewall.aliases.refreshLabel")} loading={loading && aliases.length > 0} onClick={() => void load()} />
            <Button disabled={!single} onClick={() => single && setDialog({ kind: "edit", alias: single })}>{t("common.edit")}</Button>
            <Button disabled={!selected.length} onClick={() => setDialog({ kind: "delete", aliases: selected })}>{t("common.delete")}</Button>
            <Button variant="primary" onClick={() => setDialog({ kind: "create" })}>{t("firewall.createAlias")}</Button>
          </SpaceBetween>
        }
      />

      {dialog?.kind === "create" || dialog?.kind === "edit" ? (
        <AliasModal
          key={dialog.kind === "edit" ? dialog.alias.name : "create"}
          alias={dialog.kind === "edit" ? dialog.alias : null}
          onDismiss={() => setDialog(null)}
          onSaved={(message) => {
            setDialog(null);
            addSuccess(message);
            void load();
          }}
        />
      ) : null}

      <DeleteModal
        visible={dialog?.kind === "delete"}
        header={dialog?.kind === "delete" && dialog.aliases.length > 1 ? formatMessage(t("firewall.aliases.deleteManyTitle"), { count: dialog.aliases.length }) : t("firewall.deleteAliasModalTitle")}
        resourceNames={dialog?.kind === "delete" ? dialog.aliases.map((alias) => alias.name) : []}
        consequences={t("firewall.aliases.deleteConsequences")}
        loading={deleting}
        onDismiss={() => setDialog(null)}
        onConfirm={() => { if (dialog?.kind === "delete") void deleteAliases(dialog.aliases); }}
      />
    </SpaceBetween>
  );
}
