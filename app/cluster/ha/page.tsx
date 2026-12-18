"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import AppLink from "@/app/components/app-link";
import DeleteModal from "@/app/components/delete-modal";
import { EmptyState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { ResourceStatus } from "@/app/components/resource-status";
import { useNotifications } from "@/app/components/notifications";
import { useResourceTaskRefresh } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { apiGet, apiSend, errorMessage } from "@/app/cluster/_shared/api";
import { CollectionTable, type CollectionColumn } from "@/app/cluster/_shared/collection-table";
import { useGuestsAndNodes } from "@/app/cluster/_shared/guests";
import { HA_PATHS, HaStateStatus, haResourceHref, haResourceVmid, haStateLabel, mergeLiveState, type HaGroup, type HaResource, type HaStatusEntry } from "./_components/ha-model";
import { HaResourceModal } from "./_components/ha-resource-modal";

type Dialog = { kind: "create" } | { kind: "edit"; resource: HaResource } | { kind: "delete"; resource: HaResource };

/** Compact summary of the HA manager: quorum, manager node, and local resource managers. */
function ManagerStatus({ entries, loading, resourceCount }: { entries: HaStatusEntry[]; loading: boolean; resourceCount: number }) {
  const { t } = useTranslation();
  const quorum = entries.find((entry) => entry.type === "quorum");
  const master = entries.find((entry) => entry.type === "master");
  const lrms = entries.filter((entry) => entry.type === "lrm");
  const activeLrms = lrms.filter((entry) => /\(active/.test(entry.status ?? "") || entry.state === "active").length;
  const quorate = quorum ? quorum.quorate === 1 || quorum.status === "OK" : null;
  return (
    <Container header={<Header variant="h2" description={t("cluster.ha.managerDescription")}>{t("cluster.ha.managerStatus")}</Header>}>
      {loading && !entries.length ? <StatusIndicator type="loading">{t("cluster.ha.loadingStatus")}</StatusIndicator> : (
        <KeyValuePairs
          columns={4}
          items={[
            { label: t("cluster.ha.quorum"), value: quorate === null ? "-" : <ResourceStatus kind="node" status={quorate ? "online" : "offline"} label={quorate ? t("cluster.ha.quorumOk") : t("cluster.ha.noQuorum")} /> },
            { label: t("cluster.ha.managerNode"), value: valueOrDash(master?.node) },
            { label: t("cluster.ha.localManagers"), value: lrms.length ? formatMessage(t("cluster.ha.localManagersActive"), { active: activeLrms, total: lrms.length }) : "-" },
            { label: t("cluster.ha.managedResources"), value: String(resourceCount) },
          ]}
        />
      )}
    </Container>
  );
}

export default function HaResourcesPage() {
  const { t } = useTranslation();
  const { addSuccess, addError } = useNotifications();
  const { guests, loading: guestsLoading } = useGuestsAndNodes(true);
  const [resources, setResources] = useState<HaResource[]>([]);
  const [groups, setGroups] = useState<HaGroup[]>([]);
  const [statusEntries, setStatusEntries] = useState<HaStatusEntry[]>([]);
  const [selected, setSelected] = useState<HaResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [deleting, setDeleting] = useState(false);
  usePageHelp("cluster.haResources");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [nextResources, nextGroups, liveStatus] = await Promise.all([
        apiGet<HaResource[]>(HA_PATHS.resources),
        apiGet<HaGroup[]>(HA_PATHS.groups),
        apiGet<HaStatusEntry[]>(HA_PATHS.status),
      ]);
      const merged = mergeLiveState(nextResources ?? [], liveStatus ?? []);
      setResources(merged);
      setSelected((current) => current.flatMap((item) => merged.filter((resource) => resource.sid === item.sid)));
      setGroups((nextGroups ?? []).slice().sort((a, b) => a.group.localeCompare(b.group)));
      setStatusEntries(liveStatus ?? []);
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

  const deleteResource = useCallback(async (resource: HaResource) => {
    setDeleting(true);
    try {
      await apiSend(`${HA_PATHS.resources}/${encodeURIComponent(resource.sid)}`, "DELETE");
      addSuccess(t("cluster.ha.resourceDeleted"));
      setSelected([]);
      await loadData();
    } catch (deleteError) {
      addError(errorMessage(deleteError, t("cluster.ha.resourceDeleteFailed")));
    } finally {
      setDeleting(false);
      setDialog(null);
    }
  }, [addError, addSuccess, loadData, t]);

  const guestNames = useMemo(() => new Map(guests.map((guest) => [guest.vmid, guest.name ?? ""])), [guests]);

  const columns = useMemo<CollectionColumn<HaResource>[]>(() => [
    {
      id: "sid",
      header: t("cluster.ha.sid"),
      cell: (resource) => {
        const href = haResourceHref(resource.sid);
        return href ? <AppLink href={href}>{resource.sid}</AppLink> : resource.sid;
      },
      sortingField: "sid",
      isRowHeader: true,
      alwaysVisible: true,
    },
    {
      id: "name",
      width: 180,
      header: t("cluster.ha.guestName"),
      cell: (resource) => valueOrDash(guestNames.get(haResourceVmid(resource.sid) ?? -1)),
      sortingComparator: (a, b) => (guestNames.get(haResourceVmid(a.sid) ?? -1) ?? "").localeCompare(guestNames.get(haResourceVmid(b.sid) ?? -1) ?? ""),
      filterText: (resource) => guestNames.get(haResourceVmid(resource.sid) ?? -1) ?? "",
    },
    { id: "status", header: t("cluster.ha.status"), cell: (resource) => <HaStateStatus state={resource.status} />, width: 150, sortingField: "status", filterText: (resource) => haStateLabel(resource.status, t) },
    { id: "state", header: t("cluster.ha.requestedState"), cell: (resource) => haStateLabel(resource.state, t), sortingField: "state", filterText: (resource) => haStateLabel(resource.state, t) },
    { id: "node", header: t("cluster.ha.node"), cell: (resource) => valueOrDash(resource.node), sortingField: "node" },
    { id: "group", header: t("cluster.ha.group"), cell: (resource) => (resource.group ? <AppLink href="/cluster/ha/groups">{resource.group}</AppLink> : "-"), sortingField: "group", width: 150 },
    { id: "maxRestart", header: t("cluster.ha.maxRestart"), cell: (resource) => String(resource.max_restart ?? 1), sortingComparator: (a, b) => (a.max_restart ?? 1) - (b.max_restart ?? 1) },
    { id: "maxRelocate", header: t("cluster.ha.maxRelocate"), cell: (resource) => String(resource.max_relocate ?? 1), sortingComparator: (a, b) => (a.max_relocate ?? 1) - (b.max_relocate ?? 1) },
    { id: "requestState", header: t("cluster.ha.managerRequest"), cell: (resource) => (resource.request_state ? haStateLabel(resource.request_state, t) : "-"), sortingField: "request_state", defaultHidden: true },
    { id: "comment", header: t("cluster.ha.comment"), cell: (resource) => valueOrDash(resource.comment), sortingField: "comment" },
  ], [guestNames, t]);

  const resource = selected.length === 1 ? selected[0] : null;

  return (
    <SpaceBetween size="l">
      {error ? (
        <Alert type="error" header={t("cluster.ha.failedToLoad")} action={<Button onClick={() => void loadData()}>{t("common.retry")}</Button>}>
          {error}
        </Alert>
      ) : null}

      <ManagerStatus entries={statusEntries} loading={loading} resourceCount={resources.length} />

      <CollectionTable<HaResource>
        items={resources}
        columns={columns}
        trackBy={(item) => item.sid}
        itemLabel={(item) => item.sid}
        loading={loading && !resources.length}
        loadingText={t("cluster.ha.loadingResources")}
        preferencesKey="cluster-ha-resources"
        pageSizeLabel={t("cluster.ha.resourcesPageSizeLabel")}
        title={t("cluster.ha.resourcesTitle")}
        description={t("cluster.ha.resourcesDescription")}
        info={<InfoLink helpId="cluster.haResources" />}
        filteringPlaceholder={t("cluster.ha.findResources")}
        selectionType="single"
        selectedItems={selected}
        onSelectionChange={setSelected}
        empty={
          <EmptyState
            title={t("cluster.ha.noResources")}
            description={t("cluster.ha.noResourcesDescription")}
            action={<Button onClick={() => setDialog({ kind: "create" })}>{t("cluster.ha.addResource")}</Button>}
          />
        }
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" ariaLabel={t("cluster.ha.refreshResources")} loading={loading && resources.length > 0} onClick={() => void loadData()} />
            <Button disabled={!resource} onClick={() => resource && setDialog({ kind: "edit", resource })}>{t("common.edit")}</Button>
            <Button disabled={!resource} onClick={() => resource && setDialog({ kind: "delete", resource })}>{t("common.delete")}</Button>
            <Button variant="primary" onClick={() => setDialog({ kind: "create" })}>{t("cluster.ha.addResource")}</Button>
          </SpaceBetween>
        }
      />

      {dialog?.kind === "create" || dialog?.kind === "edit" ? (
        <HaResourceModal
          key={dialog.kind === "edit" ? dialog.resource.sid : "create"}
          resource={dialog.kind === "edit" ? dialog.resource : null}
          groups={groups}
          guests={guests}
          guestsLoading={guestsLoading}
          managedSids={resources.map((item) => item.sid)}
          onDismiss={() => setDialog(null)}
          onSaved={(message) => {
            setDialog(null);
            addSuccess(message);
            void loadData();
          }}
        />
      ) : null}

      <DeleteModal
        visible={dialog?.kind === "delete"}
        header={t("cluster.ha.deleteResourceModalTitle")}
        resourceNames={dialog?.kind === "delete" ? [dialog.resource.sid] : []}
        consequences={t("cluster.ha.deleteResourceConsequences")}
        loading={deleting}
        onDismiss={() => setDialog(null)}
        onConfirm={() => { if (dialog?.kind === "delete") void deleteResource(dialog.resource); }}
      />
    </SpaceBetween>
  );
}
