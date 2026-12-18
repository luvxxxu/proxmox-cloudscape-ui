"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import SpaceBetween from "@cloudscape-design/components/space-between";
import AppLink from "@/app/components/app-link";
import DeleteModal from "@/app/components/delete-modal";
import { EmptyState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { useNotifications } from "@/app/components/notifications";
import { useResourceTaskRefresh } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { apiGet, apiSend, errorMessage, isFlagSet } from "@/app/cluster/_shared/api";
import { CollectionTable, type CollectionColumn } from "@/app/cluster/_shared/collection-table";
import { HA_PATHS, formatGroupNodes, type HaGroup, type HaResource } from "../_components/ha-model";
import { HaGroupModal } from "../_components/ha-group-modal";

type Dialog = { kind: "create" } | { kind: "edit"; group: HaGroup } | { kind: "delete"; group: HaGroup };

export default function HaGroupsPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { addSuccess, addError } = useNotifications();
  const [groups, setGroups] = useState<HaGroup[]>([]);
  const [resources, setResources] = useState<HaResource[]>([]);
  const [selected, setSelected] = useState<HaGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [deleting, setDeleting] = useState(false);
  usePageHelp("cluster.haGroups");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [nextGroups, nextResources] = await Promise.all([
        apiGet<HaGroup[]>(HA_PATHS.groups),
        apiGet<HaResource[]>(HA_PATHS.resources),
      ]);
      const sorted = (nextGroups ?? []).slice().sort((a, b) => a.group.localeCompare(b.group));
      setGroups(sorted);
      setResources(nextResources ?? []);
      setSelected((current) => current.flatMap((item) => sorted.filter((group) => group.group === item.group)));
      setError(null);
    } catch (loadError) {
      setError(errorMessage(loadError, t("cluster.ha.failedToLoad")));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useResourceTaskRefresh(loadData);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load from the Proxmox VE API; state updates when the request settles.
    void loadData();
  }, [loadData]);

  const memberCount = useCallback((group: string) => resources.filter((resource) => resource.group === group).length, [resources]);

  const deleteGroup = useCallback(async (group: HaGroup) => {
    setDeleting(true);
    try {
      await apiSend(`${HA_PATHS.groups}/${encodeURIComponent(group.group)}`, "DELETE");
      addSuccess(t("cluster.ha.groupDeleted"));
      setSelected([]);
      await loadData();
    } catch (deleteError) {
      addError(errorMessage(deleteError, t("cluster.ha.groupDeleteFailed")));
    } finally {
      setDeleting(false);
      setDialog(null);
    }
  }, [addError, addSuccess, loadData, t]);

  const yesNo = useCallback((value: unknown) => (isFlagSet(value) ? t("common.yes") : t("common.no")), [t]);

  const columns = useMemo<CollectionColumn<HaGroup>[]>(() => [
    { id: "group", header: t("cluster.ha.groupName"), cell: (group) => group.group, sortingField: "group", isRowHeader: true, alwaysVisible: true },
    { id: "nodes", header: t("cluster.ha.nodesWithPriority"), cell: (group) => formatGroupNodes(group.nodes), sortingField: "nodes" },
    {
      id: "resources",
      header: t("cluster.ha.resourcesColumn"),
      cell: (group) => {
        const count = memberCount(group.group);
        return count ? <AppLink href="/cluster/ha">{String(count)}</AppLink> : "0";
      },
      sortingComparator: (a, b) => memberCount(a.group) - memberCount(b.group),
    },
    { id: "restricted", header: t("cluster.ha.restricted"), cell: (group) => yesNo(group.restricted), sortingComparator: (a, b) => Number(isFlagSet(a.restricted)) - Number(isFlagSet(b.restricted)), filterText: (group) => yesNo(group.restricted) },
    { id: "nofailback", header: t("cluster.ha.noFailback"), cell: (group) => yesNo(group.nofailback), sortingComparator: (a, b) => Number(isFlagSet(a.nofailback)) - Number(isFlagSet(b.nofailback)), filterText: (group) => yesNo(group.nofailback) },
    { id: "comment", header: t("cluster.ha.comment"), cell: (group) => valueOrDash(group.comment), sortingField: "comment" },
  ], [memberCount, t, yesNo]);

  const group = selected.length === 1 ? selected[0] : null;
  const deleteTarget = dialog?.kind === "delete" ? dialog.group : null;
  const deleteMembers = deleteTarget ? memberCount(deleteTarget.group) : 0;

  return (
    <SpaceBetween size="l">
      <Alert type="info" header={t("cluster.ha.legacyGroupsHeader")} action={<Button onClick={() => router.push("/api-explorer")}>{t("cluster.ha.affinityRulesLink")}</Button>}>
        {t("cluster.ha.legacyGroupsNotice")}
      </Alert>
      {error ? (
        <Alert type="error" header={t("cluster.ha.failedToLoad")} action={<Button onClick={() => void loadData()}>{t("common.retry")}</Button>}>
          {error}
        </Alert>
      ) : null}

      <CollectionTable<HaGroup>
        items={groups}
        columns={columns}
        trackBy={(item) => item.group}
        itemLabel={(item) => item.group}
        loading={loading && !groups.length}
        loadingText={t("cluster.ha.loadingGroups")}
        preferencesKey="cluster-ha-groups"
        pageSizeLabel={t("cluster.ha.groupsPageSizeLabel")}
        title={t("cluster.ha.groupsTitle")}
        description={t("cluster.ha.groupsDescription")}
        info={<InfoLink helpId="cluster.haGroups" />}
        filteringPlaceholder={t("cluster.ha.findGroups")}
        selectionType="single"
        selectedItems={selected}
        onSelectionChange={setSelected}
        empty={
          <EmptyState
            title={t("cluster.ha.noGroups")}
            description={t("cluster.ha.noGroupsDescription")}
            action={<Button onClick={() => setDialog({ kind: "create" })}>{t("cluster.ha.createGroup")}</Button>}
          />
        }
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" ariaLabel={t("cluster.ha.refreshGroups")} loading={loading && groups.length > 0} onClick={() => void loadData()} />
            <Button disabled={!group} onClick={() => group && setDialog({ kind: "edit", group })}>{t("common.edit")}</Button>
            <Button disabled={!group} onClick={() => group && setDialog({ kind: "delete", group })}>{t("common.delete")}</Button>
            <Button variant="primary" onClick={() => setDialog({ kind: "create" })}>{t("cluster.ha.createGroup")}</Button>
          </SpaceBetween>
        }
      />

      {dialog?.kind === "create" || dialog?.kind === "edit" ? (
        <HaGroupModal
          key={dialog.kind === "edit" ? dialog.group.group : "create"}
          group={dialog.kind === "edit" ? dialog.group : null}
          onDismiss={() => setDialog(null)}
          onSaved={(message) => {
            setDialog(null);
            addSuccess(message);
            void loadData();
          }}
        />
      ) : null}

      <DeleteModal
        visible={!!deleteTarget}
        header={t("cluster.ha.deleteGroupModalTitle")}
        resourceNames={deleteTarget ? [deleteTarget.group] : []}
        consequences={deleteMembers ? formatMessage(t("cluster.ha.groupInUse"), { count: deleteMembers }) : undefined}
        loading={deleting}
        onDismiss={() => setDialog(null)}
        onConfirm={() => { if (deleteTarget) void deleteGroup(deleteTarget); }}
      />
    </SpaceBetween>
  );
}
