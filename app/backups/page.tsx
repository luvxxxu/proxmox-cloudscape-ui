"use client";

import { useResourceTaskRefresh } from "@/app/lib/resource-request";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import Pagination from "@cloudscape-design/components/pagination";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import AppLink from "@/app/components/app-link";
import DeleteModal from "@/app/components/delete-modal";
import { EMPTY_VALUE, EmptyState, NoMatchState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { formatResourceBytes as formatBytes } from "@/app/lib/resource-api";
import { requestResource } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { TablePreferencesModal, collectionCounter, matchCountText, formatTimestamp, usePersistedPreferences, useSearchParamFilter, type TablePreferences } from "../storage/_components/collection-utils";
import { loadBackups, type BackupRow, type ClusterResource, type GuestType, type PveStorage } from "./_components/backup-data";
import CreateBackupModal from "./_components/create-backup-modal";
import RestoreBackupModal from "./_components/restore-backup-modal";

const DEFAULT_PREFERENCES: TablePreferences = {
  pageSize: 20,
  wrapLines: false,
  stripedRows: false,
  contentDensity: "comfortable",
  contentDisplay: [
    { id: "name", visible: true },
    { id: "guest", visible: true },
    { id: "guestType", visible: false },
    { id: "ctime", visible: true },
    { id: "size", visible: true },
    { id: "storage", visible: true },
    { id: "nodes", visible: true },
    { id: "format", visible: false },
    { id: "protected", visible: false },
    { id: "notes", visible: false },
  ],
};

export default function BackupsPage() {
  const { t } = useTranslation();
  const { addError, trackTask, addSuccess } = useNotifications();
  usePageHelp("backups.list");

  const [backups, setBackups] = useState<BackupRow[]>([]);
  const [resources, setResources] = useState<ClusterResource[]>([]);
  const [storages, setStorages] = useState<PveStorage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preferences, setPreferences] = usePersistedPreferences("backups", DEFAULT_PREFERENCES);
  const [createVisible, setCreateVisible] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<BackupRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BackupRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const result = await loadBackups();
      setBackups(result.backups);
      setResources(result.resources);
      setStorages(result.storages);
      setError(result.errors.length ? result.errors.join("; ") : null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t("backups.failedToLoad"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useResourceTaskRefresh(loadData);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Start the external API request and its loading indicator when this view mounts.
    void loadData();
  }, [loadData]);

  const guestNames = useMemo(() => new Map(resources.map((resource) => [resource.vmid, resource])), [resources]);

  const guestTypeLabel = useCallback((guestType: GuestType) => t(`backups.guestTypes.${guestType}`), [t]);

  const columnDefinitions = useMemo<TableProps.ColumnDefinition<BackupRow>[]>(() => [
    { id: "name", header: t("backups.columns.backup"), cell: (item) => item.name, sortingField: "name", isRowHeader: true, width: 250, minWidth: 180 },
    {
      id: "guest",
      header: t("backups.columns.guest"),
      cell: (item) => {
        if (!item.vmid) return EMPTY_VALUE;
        const guest = guestNames.get(item.vmid);
        const label = guest?.name ? `${item.vmid} (${guest.name})` : String(item.vmid);
        if (!guest || item.guestType === "unknown") return label;
        return <AppLink href={`/${item.guestType === "lxc" ? "containers" : "vms"}/${item.vmid}`}>{label}</AppLink>;
      },
      sortingComparator: (a, b) => a.vmid - b.vmid,
      width: 190, minWidth: 120,
    },
    {
      id: "guestType",
      header: t("backups.columns.guestType"),
      cell: (item) => guestTypeLabel(item.guestType),
      sortingComparator: (a, b) => guestTypeLabel(a.guestType).localeCompare(guestTypeLabel(b.guestType)),
      width: 140, minWidth: 110,
    },
    { id: "ctime", header: t("backups.columns.created"), cell: (item) => formatTimestamp(item.ctime), sortingComparator: (a, b) => (a.ctime ?? 0) - (b.ctime ?? 0), width: 185, minWidth: 170 },
    { id: "size", header: t("backups.size"), cell: (item) => formatBytes(item.size), sortingComparator: (a, b) => (a.size ?? 0) - (b.size ?? 0), width: 100, minWidth: 90 },
    { id: "storage", header: t("backups.storage"), cell: (item) => item.storage, sortingField: "storage", width: 130, minWidth: 90 },
    { id: "nodes", header: t("backups.columns.nodes"), cell: (item) => item.nodes.join(", "), sortingField: "node", width: 170, minWidth: 100 },
    { id: "format", header: t("backups.format"), cell: (item) => valueOrDash(item.format), sortingField: "format", width: 100, minWidth: 80 },
    { id: "protected", header: t("backups.columns.protected"), cell: (item) => (item.protected ? t("common.yes") : t("common.no")), width: 110, minWidth: 90 },
    { id: "notes", header: t("backups.notes"), cell: (item) => valueOrDash(item.notes?.trim()), width: 180, minWidth: 120 },
  ], [guestNames, guestTypeLabel, t]);

  const { actions, items, collectionProps, filterProps, filteredItemsCount, paginationProps } = useCollection(backups, {
    filtering: {
      filteringFunction: (item, filteringText) => {
        const query = filteringText.trim().toLowerCase();
        if (!query) return true;
        return [
          item.volid,
          String(item.vmid),
          guestNames.get(item.vmid)?.name ?? "",
          guestTypeLabel(item.guestType),
          formatTimestamp(item.ctime),
          item.storage,
          ...item.nodes,
          item.format,
          item.notes ?? "",
        ].some((value) => value.toLowerCase().includes(query));
      },
      empty: (
        <EmptyState
          title={t("backups.noBackups")}
          description={t("backups.emptyDescription")}
          action={<Button onClick={() => setCreateVisible(true)}>{t("backups.backUpNow")}</Button>}
        />
      ),
      // eslint-disable-next-line react-hooks/immutability -- Cloudscape calls this event handler only after useCollection has returned its actions.
      noMatch: <NoMatchState onClearFilter={() => actions.setFiltering("")} />,
    },
    sorting: { defaultState: { sortingColumn: columnDefinitions[3], isDescending: true } },
    pagination: { pageSize: preferences.pageSize },
    selection: { trackBy: "id" },
  });

  useSearchParamFilter(actions.setFiltering);

  const selected = collectionProps.selectedItems?.[0];

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      const upid = await requestResource<string>(
        `/api/proxmox/nodes/${deleteTarget.node}/storage/${deleteTarget.storage}/content/${encodeURIComponent(deleteTarget.volid)}`,
        { method: "DELETE" },
      );
      if (upid) trackTask(upid, deleteTarget.node, formatMessage(t("backups.deleteTaskStarted"), { vmid: deleteTarget.vmid }));
      else addSuccess(formatMessage(t("backups.deleteQueued"), { vmid: deleteTarget.vmid }));
      setDeleteTarget(null);
      actions.setSelectedItems([]);
      await loadData();
    } catch (deleteError) {
      addError(deleteError instanceof Error ? deleteError.message : t("backups.failedToDelete"));
    } finally {
      setDeleting(false);
    }
  };

  const handleDownload = (backup: BackupRow) => {
    window.open(
      `/api/proxmox/nodes/${backup.node}/storage/${backup.storage}/content/${encodeURIComponent(backup.volid)}?download=1`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  return (
    <SpaceBetween size="m">
      {error ? (
        <Alert type="error" header={t("backups.failedToLoad")} action={<Button onClick={() => void loadData()}>{t("common.retry")}</Button>}>
          {error}
        </Alert>
      ) : null}

      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columnDefinitions}
        columnDisplay={preferences.contentDisplay}
        variant="full-page"
        stickyHeader
        resizableColumns
        enableKeyboardNavigation
        selectionType="single"
        trackBy="id"
        loading={loading && backups.length === 0}
        loadingText={t("backups.loadingBackups")}
        wrapLines={preferences.wrapLines}
        stripedRows={preferences.stripedRows}
        contentDensity={preferences.contentDensity}
        ariaLabels={{
          selectionGroupLabel: t("backups.selectionGroupLabel"),
          itemSelectionLabel: (_, item) => item.name,
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={collectionCounter(collectionProps.selectedItems?.length ?? 0, backups.length)}
            description={t("backups.listDescription")}
            info={<InfoLink helpId="backups.list" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("backups.refreshAriaLabel")} loading={loading && backups.length > 0} onClick={() => void loadData()} />
                <ButtonDropdown
                  disabled={!selected}
                  items={[
                    { id: "restore", text: t("backups.restore"), disabled: selected?.guestType === "unknown", disabledReason: t("backups.unknownBackupType") },
                    { id: "download", text: t("backups.download"), external: true, externalIconAriaLabel: t("common.opensInNewTab") },
                    { id: "delete", text: t("common.delete"), disabled: selected?.protected, disabledReason: t("backups.protectedReason") },
                  ]}
                  onItemClick={({ detail }) => {
                    if (!selected) return;
                    if (detail.id === "restore") setRestoreTarget(selected);
                    if (detail.id === "download") handleDownload(selected);
                    if (detail.id === "delete") setDeleteTarget(selected);
                  }}
                >
                  {t("common.actions")}
                </ButtonDropdown>
                <Button variant="primary" onClick={() => setCreateVisible(true)}>{t("backups.backUpNow")}</Button>
              </SpaceBetween>
            }
          >
            {t("backups.pageTitle")}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={t("backups.findBackups")}
            filteringAriaLabel={t("backups.findBackups")}
            countText={matchCountText(t, "backups", filteredItemsCount ?? 0)}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferencesModal
            preferences={preferences}
            onConfirm={setPreferences}
            pageSizeOptions={[
              { value: 10, label: t("backups.backupsCount10") },
              { value: 20, label: t("backups.backupsCount20") },
              { value: 50, label: t("backups.backupsCount50") },
            ]}
            columnOptions={[
              { id: "name", label: t("backups.columns.backup"), alwaysVisible: true },
              { id: "guest", label: t("backups.columns.guest") },
              { id: "guestType", label: t("backups.columns.guestType") },
              { id: "ctime", label: t("backups.columns.created") },
              { id: "size", label: t("backups.size") },
              { id: "storage", label: t("backups.storage") },
              { id: "nodes", label: t("backups.columns.nodes") },
              { id: "format", label: t("backups.format") },
              { id: "protected", label: t("backups.columns.protected") },
              { id: "notes", label: t("backups.notes") },
            ]}
          />
        }
      />

      {createVisible ? (
        <CreateBackupModal
          resources={resources}
          storages={storages}
          onDismiss={() => setCreateVisible(false)}
          onStarted={() => setCreateVisible(false)}
        />
      ) : null}

      {restoreTarget ? (
        <RestoreBackupModal
          key={restoreTarget.id}
          backup={restoreTarget}
          resources={resources}
          storages={storages}
          onDismiss={() => setRestoreTarget(null)}
          onStarted={() => setRestoreTarget(null)}
        />
      ) : null}

      <DeleteModal
        visible={deleteTarget !== null}
        header={t("backups.deleteModalTitle")}
        resourceNames={deleteTarget ? [deleteTarget.name] : []}
        consequences={deleteTarget?.shared ? formatMessage(t("backups.deleteSharedConsequences"), { storage: deleteTarget.storage }) : undefined}
        loading={deleting}
        onDismiss={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </SpaceBetween>
  );
}
