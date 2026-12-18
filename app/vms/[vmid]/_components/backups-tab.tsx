"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { EmptyState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import DeleteModal from "@/app/components/delete-modal";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import type { StorageSummary, VmBackupItem } from "./types";
import { encodeFormBody, errorText, fetchProxmox, formatBytes, formatTimestamp, storageSupportsContent } from "./utils";

/**
 * Backups on every active backup storage of the VM's node. Loads the first time the tab opens and keeps
 * the list while the user switches tabs; a node change (migration) discards the previous node's list.
 */
export function useVmBackups(node: string | undefined, vmid: number, active: boolean) {
  const { t } = useTranslation();
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [backups, setBackups] = useState<VmBackupItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nodeRef = useRef(node);
  useEffect(() => { nodeRef.current = node; }, [node]);

  const load = useCallback(async () => {
    if (!node) return;
    const requestNode = node;
    try {
      setLoading(true);
      const storages = await fetchProxmox<StorageSummary[]>(`/api/proxmox/nodes/${encodeURIComponent(node)}/storage`);
      const backupStorages = (storages ?? []).filter((storage) => storageSupportsContent(storage, "backup"));
      const results = await Promise.all(backupStorages.map(async (storage) => {
        const items = await fetchProxmox<Array<Omit<VmBackupItem, "storage">>>(
          `/api/proxmox/nodes/${encodeURIComponent(node)}/storage/${encodeURIComponent(storage.storage)}/content?content=backup&vmid=${vmid}`,
        );
        // The vmid query already narrows the list; filtering again guards against storages that ignore it.
        return (items ?? [])
          .filter((item) => item.vmid === undefined || Number(item.vmid) === vmid)
          .map((item) => ({ ...item, storage: storage.storage }));
      }));
      if (nodeRef.current !== requestNode) return;
      setBackups(results.flat().sort((left, right) => (right.ctime ?? 0) - (left.ctime ?? 0)));
      setError(null);
    } catch (loadError) {
      if (nodeRef.current !== requestNode) return;
      setError(errorText(loadError, t("vmDetail.backups.loadError")));
    } finally {
      if (nodeRef.current === requestNode) setLoading(false);
    }
  }, [node, t, vmid]);

  useEffect(() => {
    if (!active || !node || loadedFor === node) return;
    // Load the tab's data once per node; the loaded marker prevents repeat requests.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoadedFor(node);
    setBackups([]);
    setError(null);
    void load();
  }, [active, load, loadedFor, node]);

  const current = loadedFor === node;
  return { backups: current ? backups : [], loading: current ? loading : active, error: current ? error : null, reload: load };
}

export default function BackupsTab({ node, state }: { node: string; state: ReturnType<typeof useVmBackups> }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const { backups, loading, error, reload } = state;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = backups.find((backup) => backup.volid === selectedId) ?? null;
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const remove = async (backup: VmBackupItem) => {
    try {
      setDeleting(true);
      setDeleteError(null);
      await fetchProxmox(`/api/proxmox/nodes/${encodeURIComponent(node)}/storage/${encodeURIComponent(backup.storage)}/content/${encodeURIComponent(backup.volid)}`, {
        method: "DELETE",
        ...encodeFormBody(new URLSearchParams()),
      });
      setDeleteOpen(false);
      setSelectedId(null);
      addSuccess(t("vmDetail.backups.deleted"));
      await reload();
    } catch (removeError) {
      setDeleteError(errorText(removeError, t("vmDetail.backups.deleteFailed")));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <SpaceBetween size="l">
      {error && (
        <Alert type="error" header={t("vmDetail.backups.loadError")} action={<Button onClick={() => void reload()}>{t("common.retry")}</Button>}>
          {error}
        </Alert>
      )}
      <Table
        variant="container"
        wrapLines
        trackBy="volid"
        items={backups}
        loading={loading && backups.length === 0}
        loadingText={t("vmDetail.backups.loading")}
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => setSelectedId(detail.selectedItems[0]?.volid ?? null)}
        ariaLabels={{
          selectionGroupLabel: t("vmDetail.backups.selectionGroup"),
          itemSelectionLabel: (_, item) => item.volid,
        }}
        columnDefinitions={[
          { id: "volid", header: t("vmDetail.backups.volume"), cell: ({ volid }) => volid.replace(/^[^:]+:(backup\/)?/, ""), isRowHeader: true },
          { id: "storage", header: t("vmDetail.backups.storage"), cell: ({ storage }) => storage },
          { id: "date", header: t("vmDetail.backups.created"), cell: ({ ctime }) => formatTimestamp(ctime) },
          { id: "size", header: t("vmDetail.backups.size"), cell: ({ size }) => (typeof size === "number" ? formatBytes(size) : valueOrDash(undefined)) },
          { id: "notes", header: t("vmDetail.backups.notes"), cell: ({ notes }) => valueOrDash(notes?.trim()) },
        ]}
        empty={<EmptyState title={t("vmDetail.backups.empty")} description={formatMessage(t("vmDetail.backups.emptyDescription"), { node })} />}
        header={
          <Header
            variant="h2"
            counter={selected ? `(1/${backups.length})` : `(${backups.length})`}
            info={<InfoLink helpId="vmDetail.backups" />}
            description={formatMessage(t("vmDetail.backups.description"), { node })}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("vmDetail.backups.refresh")} loading={loading} onClick={() => void reload()} />
                <Button disabled={!selected} onClick={() => { setDeleteError(null); setDeleteOpen(true); }}>{t("common.delete")}</Button>
              </SpaceBetween>
            }
          >
            {t("vmDetail.backups.title")}
          </Header>
        }
      />
      <DeleteModal
        visible={deleteOpen && !!selected}
        header={t("vmDetail.backups.deleteHeader")}
        resourceNames={selected ? [selected.volid] : []}
        loading={deleting}
        onDismiss={() => { setDeleteOpen(false); setDeleteError(null); }}
        onConfirm={() => { if (selected) void remove(selected); }}
      >
        {deleteError && <Alert type="error">{deleteError}</Alert>}
      </DeleteModal>
    </SpaceBetween>
  );
}
