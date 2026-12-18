"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import SpaceBetween from "@cloudscape-design/components/space-between";
import AppLink from "@/app/components/app-link";
import DeleteModal from "@/app/components/delete-modal";
import { EmptyState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { useNotifications } from "@/app/components/notifications";
import { useTranslation } from "@/app/lib/use-translation";
import { apiGet, apiSend, errorMessage } from "@/app/cluster/_shared/api";
import { CollectionTable, type CollectionColumn } from "@/app/cluster/_shared/collection-table";
import { FIREWALL_PATHS, type FirewallGroup } from "../_components/firewall-model";
import { NameCommentModal } from "../_components/name-comment-modal";

type Dialog = { kind: "create" } | { kind: "edit"; group: FirewallGroup } | { kind: "delete"; groups: FirewallGroup[] };

export default function SecurityGroupsPage() {
  const { t } = useTranslation();
  const { addSuccess, addError } = useNotifications();
  const [groups, setGroups] = useState<FirewallGroup[]>([]);
  const [selected, setSelected] = useState<FirewallGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [deleting, setDeleting] = useState(false);
  usePageHelp("firewall.securityGroups");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const next = ((await apiGet<FirewallGroup[]>(FIREWALL_PATHS.groups)) ?? []).slice().sort((a, b) => a.group.localeCompare(b.group));
      setGroups(next);
      setSelected((current) => current.flatMap((item) => next.filter((group) => group.group === item.group)));
      setError(null);
    } catch (loadError) {
      setError(errorMessage(loadError, t("firewall.failedToLoadGroups")));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load from the Proxmox VE API; state updates when the request settles.
    void load();
  }, [load]);

  const deleteGroups = useCallback(async (targets: FirewallGroup[]) => {
    setDeleting(true);
    const failures: string[] = [];
    for (const target of targets) {
      try {
        await apiSend(FIREWALL_PATHS.group(target.group), "DELETE", new URLSearchParams());
        addSuccess(formatMessage(t("firewall.groupDeleted"), { name: target.group }));
      } catch (deleteError) {
        failures.push(`${target.group}: ${errorMessage(deleteError, t("firewall.deleteGroupFailed"))}`);
      }
    }
    if (failures.length) addError(failures.join("; "));
    setSelected([]);
    setDeleting(false);
    setDialog(null);
    await load();
  }, [addError, addSuccess, load, t]);

  const columns = useMemo<CollectionColumn<FirewallGroup>[]>(() => [
    {
      id: "group",
      header: t("common.name"),
      cell: (group) => <AppLink href={`/firewall/security-groups/${encodeURIComponent(group.group)}`}>{group.group}</AppLink>,
      sortingField: "group",
      isRowHeader: true,
      alwaysVisible: true,
    },
    { id: "comment", header: t("firewall.common.description"), cell: (group) => valueOrDash(group.comment), sortingField: "comment" },
  ], [t]);

  const single = selected.length === 1 ? selected[0] : null;

  return (
    <SpaceBetween size="m">
      {error ? (
        <Alert type="error" header={t("firewall.failedToLoadGroups")} action={<Button onClick={() => void load()}>{t("common.retry")}</Button>}>
          {error}
        </Alert>
      ) : null}
      <CollectionTable<FirewallGroup>
        items={groups}
        columns={columns}
        trackBy={(item) => item.group}
        itemLabel={(item) => item.group}
        loading={loading && !groups.length}
        loadingText={t("firewall.loadingGroups")}
        preferencesKey="firewall-security-groups"
        pageSizeLabel={t("firewall.groups.pageSizeLabel")}
        title={t("firewall.groups.pageTitle")}
        description={t("firewall.groups.pageDescription")}
        info={<InfoLink helpId="firewall.securityGroups" />}
        filteringPlaceholder={t("firewall.findGroups")}
        selectionType="multi"
        selectedItems={selected}
        onSelectionChange={setSelected}
        empty={
          <EmptyState
            title={t("firewall.noGroups")}
            description={t("firewall.groups.emptyDescription")}
            action={<Button onClick={() => setDialog({ kind: "create" })}>{t("firewall.groups.create")}</Button>}
          />
        }
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" ariaLabel={t("firewall.groups.refreshLabel")} loading={loading && groups.length > 0} onClick={() => void load()} />
            <Button disabled={!single} onClick={() => single && setDialog({ kind: "edit", group: single })}>{t("common.edit")}</Button>
            <Button disabled={!selected.length} onClick={() => setDialog({ kind: "delete", groups: selected })}>{t("common.delete")}</Button>
            <Button variant="primary" onClick={() => setDialog({ kind: "create" })}>{t("firewall.groups.create")}</Button>
          </SpaceBetween>
        }
      />

      {dialog?.kind === "create" || dialog?.kind === "edit" ? (
        <NameCommentModal
          key={dialog.kind === "edit" ? dialog.group.group : "create"}
          kind="group"
          existing={dialog.kind === "edit" ? { name: dialog.group.group, comment: dialog.group.comment, digest: dialog.group.digest } : null}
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
        header={dialog?.kind === "delete" && dialog.groups.length > 1 ? formatMessage(t("firewall.groups.deleteManyTitle"), { count: dialog.groups.length }) : t("firewall.deleteGroupModalTitle")}
        resourceNames={dialog?.kind === "delete" ? dialog.groups.map((group) => group.group) : []}
        consequences={t("firewall.groups.deleteConsequences")}
        loading={deleting}
        onDismiss={() => setDialog(null)}
        onConfirm={() => { if (dialog?.kind === "delete") void deleteGroups(dialog.groups); }}
      />
    </SpaceBetween>
  );
}
