"use client";

import { useCallback, useEffect, useState } from "react";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Pagination from "@cloudscape-design/components/pagination";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { EmptyState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import DeleteModal from "@/app/components/delete-modal";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { inferBackupGuestType, isStorageActive } from "@/app/lib/resource-api";
import { useTranslation } from "@/app/lib/use-translation";
import type { ContainerScope } from "./types";
import { encodeFormBody, errorText, fetchProxmox, formatBytes, formatTimestamp, storageSupportsContent } from "./utils";

interface BackupStorageSummary { storage: string; content?: string; active?: number; enabled?: number; status?: string }
interface BackupContent { volid: string; ctime?: number; size?: number; notes?: string; content?: string }
// The Storage column already names the storage, so show only the archive file name.
function backupFileName(volid: string) {
  return volid.replace(/^[^:]+:(?:backup\/)?/, "");
}

interface BackupRow { id: string; storage: string; volid: string; ctime?: number; size?: number; notes?: string }

/**
 * Backups tab: backups of this container on every active backup storage of its node. The list loads
 * the first time the tab opens; mount the tab with a key per node.
 */
export default function BackupsTab({ scope, active }: { scope: ContainerScope; active: boolean }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [backups, setBackups] = useState<BackupRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<BackupRow[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const node = encodeURIComponent(scope.node);

  const load = useCallback(async () => {
    setInitialized(true);
    try {
      setLoading(true);
      const storages = await fetchProxmox<BackupStorageSummary[]>(`/api/proxmox/nodes/${node}/storage`);
      const backupStorages = (storages ?? []).filter((storage) => isStorageActive(storage) && storageSupportsContent(storage, "backup"));
      const lists = await Promise.all(backupStorages.map(async ({ storage }) => {
        const entries = await fetchProxmox<BackupContent[]>(`/api/proxmox/nodes/${node}/storage/${storage}/content?content=backup&vmid=${scope.vmid}`);
        return (entries ?? [])
          .filter((entry) => entry.content === "backup" || inferBackupGuestType(entry.volid) === "lxc")
          .map((entry): BackupRow => ({ id: `${storage}:${entry.volid}`, storage, volid: entry.volid, ctime: entry.ctime, size: entry.size, notes: entry.notes }));
      }));
      setBackups(lists.flat().sort((left, right) => (right.ctime ?? 0) - (left.ctime ?? 0)));
      setLoadError(null);
    } catch (error) {
      setLoadError(errorText(error, t("containerDetail.backups.loadFailed")));
    } finally {
      setLoading(false);
    }
  }, [node, scope.vmid, t]);

  useEffect(() => {
    // Load the backup list once, the first time the tab opens; the refresh button reloads it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (active && !initialized) void load();
  }, [active, initialized, load]);

  const { items, collectionProps, paginationProps } = useCollection(backups, {
    pagination: { pageSize: 10 },
    sorting: { defaultState: { sortingColumn: { sortingField: "ctime" }, isDescending: true } },
  });
  const selection = selected.filter((item) => backups.some((backup) => backup.id === item.id));
  const target = selection[0] ?? null;

  const remove = async () => {
    if (!target) return;
    try {
      setDeleting(true);
      setDeleteError(null);
      await fetchProxmox(`/api/proxmox/nodes/${node}/storage/${target.storage}/content/${encodeURIComponent(target.volid)}`, { method: "DELETE", ...encodeFormBody(new URLSearchParams()) });
      addSuccess(formatMessage(t("containerDetail.backups.deleteStarted"), { name: target.volid }));
      setDeleteVisible(false);
      setSelected([]);
      await load();
    } catch (error) {
      setDeleteError(errorText(error, t("containerDetail.backups.deleteFailed")));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <SpaceBetween size="l">
      {loadError ? (
        <Alert type="error" header={t("containerDetail.backups.loadFailed")} action={<Button onClick={() => void load()}>{t("common.retry")}</Button>}>
          {loadError}
        </Alert>
      ) : null}
      <Table
        variant="container"
        {...collectionProps}
        trackBy="id"
        items={items}
        loading={loading}
        loadingText={t("containerDetail.backups.loading")}
        selectionType="single"
        selectedItems={selection}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        ariaLabels={{
          selectionGroupLabel: t("containerDetail.backups.selectionGroup"),
          itemSelectionLabel: (_, backup) => formatMessage(t("containerDetail.backups.selectItem"), { name: backup.volid }),
        }}
        header={
          <Header
            variant="h2"
            counter={selection.length ? `(1/${backups.length})` : `(${backups.length})`}
            description={t("containerDetail.backups.description")}
            info={<InfoLink helpId="containerDetail.backups" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("containerDetail.backups.refresh")} loading={loading} onClick={() => void load()} />
                <Button disabled={!target} onClick={() => { setDeleteError(null); setDeleteVisible(true); }}>{t("containerDetail.backups.delete")}</Button>
              </SpaceBetween>
            }
          >
            {t("containerDetail.backups.title")}
          </Header>
        }
        pagination={
          <Pagination
            {...paginationProps}
            ariaLabels={{
              nextPageLabel: t("containerDetail.pagination.next"),
              previousPageLabel: t("containerDetail.pagination.previous"),
              pageLabel: (page) => formatMessage(t("containerDetail.pagination.page"), { page }),
            }}
          />
        }
        columnDefinitions={[
          { id: "volid", header: t("containerDetail.backups.volume"), cell: ({ volid }) => backupFileName(volid), isRowHeader: true, sortingField: "volid" },
          { id: "storage", header: t("containerDetail.backups.storage"), cell: ({ storage }) => storage, sortingField: "storage" },
          { id: "ctime", header: t("containerDetail.backups.created"), cell: ({ ctime }) => formatTimestamp(ctime), sortingField: "ctime" },
          { id: "size", header: t("containerDetail.backups.size"), cell: ({ size }) => formatBytes(size), sortingField: "size" },
          { id: "notes", header: t("containerDetail.backups.notes"), cell: ({ notes }) => valueOrDash(notes?.trim()) },
        ]}
        empty={<EmptyState title={t("containerDetail.backups.noBackups")} description={formatMessage(t("containerDetail.backups.noBackupsDescription"), { node: scope.node })} />}
      />
      <DeleteModal
        visible={deleteVisible}
        header={t("containerDetail.backups.deleteTitle")}
        resourceNames={[target?.volid ?? ""]}
        loading={deleting}
        onDismiss={() => { setDeleteVisible(false); setDeleteError(null); }}
        onConfirm={() => void remove()}
      >
        {deleteError ? <Alert type="error" header={t("containerDetail.backups.deleteFailed")}>{deleteError}</Alert> : null}
      </DeleteModal>
    </SpaceBetween>
  );
}
