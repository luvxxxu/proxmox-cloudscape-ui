"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown, { type ButtonDropdownProps } from "@cloudscape-design/components/button-dropdown";
import CollectionPreferences from "@cloudscape-design/components/collection-preferences";
import Header from "@cloudscape-design/components/header";
import Pagination from "@cloudscape-design/components/pagination";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { EmptyState, NoMatchState, formatMessage } from "@/app/components/collection-states";
import DeleteModal from "@/app/components/delete-modal";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { useSettings } from "@/app/components/settings-context";
import { GuestPowerConfirmation, type GuestPowerAction } from "@/app/lib/guest-power-confirmation";
import { requestResource, useResourceTaskRefresh } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import {
  columnDefinitions,
  containerLabel,
  contentDisplayOptions,
  defaultPreferences,
  filterText,
  isRunning,
  isTemplate,
  pageSizeOptions,
  parsePreferences,
  type PveContainer,
  type TablePreferences,
} from "./_components/container-table";
import { CloneContainerModal, ConvertToTemplateModal, MigrateContainerModal } from "./_components/container-modals";
import { useContainerAddresses } from "./_components/use-container-addresses";
import { useStoredPreferences } from "./_components/use-stored-preferences";

const PREFERENCES_KEY = "pve-containers-table-preferences";
const POWER_TASK_KEYS: Record<GuestPowerAction, string> = {
  start: "containers.list.taskStart",
  shutdown: "containers.list.taskShutdown",
  reboot: "containers.list.taskReboot",
  stop: "containers.list.taskStop",
};

type ResourceAction = "clone" | "migrate" | "template" | "delete";

function failureMessage(vmid: number, reason: unknown) {
  return `${vmid}: ${reason instanceof Error ? reason.message : String(reason)}`;
}

export default function ContainersPage() {
  usePageHelp("containers.list");
  const router = useRouter();
  const { t } = useTranslation();
  const { confirmPowerActions, pageSize: defaultPageSize, tableDensity } = useSettings();
  const { addError, addSuccess, trackTask } = useNotifications();

  const [containers, setContainers] = useState<PveContainer[]>([]);
  const [selectedItems, setSelectedItems] = useState<PveContainer[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<GuestPowerAction | "delete" | null>(null);
  const [pendingPowerAction, setPendingPowerAction] = useState<GuestPowerAction | null>(null);
  const [openAction, setOpenAction] = useState<ResourceAction | null>(null);

  const defaults = useMemo(() => defaultPreferences(defaultPageSize, tableDensity), [defaultPageSize, tableDensity]);
  const [storedPreferences, savePreferences] = useStoredPreferences(PREFERENCES_KEY);
  const preferences = useMemo(() => parsePreferences(storedPreferences, defaults), [storedPreferences, defaults]);
  const ipColumnVisible = preferences.contentDisplay.some((item) => item.id === "ip" && item.visible);
  const addresses = useContainerAddresses(containers, ipColumnVisible);

  const loadContainers = useCallback(async () => {
    setRefreshing(true);
    try {
      const resources = await requestResource<Array<PveContainer & { type: string }>>("/api/proxmox/cluster/resources?type=vm");
      const merged = (resources ?? []).filter((guest) => guest.type === "lxc").sort((a, b) => a.vmid - b.vmid);
      setContainers(merged);
      // Keep the selection, but with fresh status so that action availability stays correct.
      setSelectedItems((current) => current.flatMap((selected) => merged.filter((item) => item.vmid === selected.vmid)));
      setError(null);
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : t("containers.list.loadErrorTitle"));
    } finally {
      setLoaded(true);
      setRefreshing(false);
    }
  }, [t]);

  useResourceTaskRefresh(loadContainers);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Start the external API request and its loading indicator when this view mounts.
    void loadContainers();
  }, [loadContainers]);

  const busy = actionLoading !== null;
  const single = selectedItems.length === 1 ? selectedItems[0] : null;
  const hasSelection = selectedItems.length > 0;
  const allStopped = hasSelection && selectedItems.every((item) => item.status === "stopped");
  const allRunning = hasSelection && selectedItems.every(isRunning);
  const canStart = allStopped && selectedItems.every((item) => !isTemplate(item));
  const canConnect = !!single && isRunning(single) && !busy;

  const runPowerAction = useCallback(async (action: GuestPowerAction) => {
    if (!selectedItems.length) return;
    setActionLoading(action);
    const targets = selectedItems;
    const results = await Promise.allSettled(targets.map(async (container) => {
      const upid = await requestResource<string>(`/api/proxmox/nodes/${encodeURIComponent(container.node)}/lxc/${container.vmid}/status/${action}`, { method: "POST" });
      if (upid) trackTask(upid, container.node, formatMessage(t(POWER_TASK_KEYS[action]), { id: container.vmid }));
    }));
    const failures = results.flatMap((result, index) => (result.status === "rejected" ? [failureMessage(targets[index].vmid, result.reason)] : []));
    if (failures.length) addError(failures.join("; "));
    setPendingPowerAction(null);
    await loadContainers();
    setActionLoading(null);
  }, [selectedItems, trackTask, addError, loadContainers, t]);

  const requestPowerAction = (action: GuestPowerAction) => {
    if (!confirmPowerActions && action !== "stop") void runPowerAction(action);
    else setPendingPowerAction(action);
  };

  const runDelete = useCallback(async () => {
    if (!selectedItems.length) return;
    setActionLoading("delete");
    const targets = selectedItems;
    try {
      const results = await Promise.allSettled(targets.map(async (container) => {
        const upid = await requestResource<string>(`/api/proxmox/nodes/${encodeURIComponent(container.node)}/lxc/${container.vmid}`, { method: "DELETE" });
        if (upid) trackTask(upid, container.node, formatMessage(t("containers.list.taskDelete"), { id: container.vmid }));
      }));
      const failed = targets.filter((_, index) => results[index].status === "rejected");
      results.forEach((result, index) => {
        if (result.status === "rejected") addError(failureMessage(targets[index].vmid, result.reason));
      });
      // Failed containers stay selected so that the person can retry or review them.
      setSelectedItems(failed);
      if (!failed.length) setOpenAction(null);
      await loadContainers();
    } catch (deleteError) {
      addError(deleteError instanceof Error ? deleteError.message : t("containers.list.deleteModal.failed"));
    } finally {
      setActionLoading(null);
    }
  }, [selectedItems, trackTask, addError, loadContainers, t]);

  const onResourceActionDone = (message: string) => {
    setOpenAction(null);
    addSuccess(message);
    void loadContainers();
  };

  const columns = useMemo(() => columnDefinitions(t), [t]);
  const rows = useMemo(
    () => containers.map((container) => (addresses[container.vmid] ? { ...container, ip: addresses[container.vmid] } : container)),
    [containers, addresses],
  );
  const filterIndex = useMemo(() => new Map(rows.map((row) => [row.vmid, filterText(t, row)])), [rows, t]);

  const { actions, items, collectionProps, filterProps, filteredItemsCount, paginationProps } = useCollection(rows, {
    filtering: {
      filteringFunction: (item, filteringText) => {
        const query = filteringText.trim().toLowerCase();
        return !query || (filterIndex.get(item.vmid) ?? "").includes(query);
      },
      empty: (
        <EmptyState
          title={t("containers.list.emptyTitle")}
          description={t("containers.list.emptyDescription")}
          action={<Button onClick={() => router.push("/containers/create")}>{t("containers.list.createContainer")}</Button>}
        />
      ),
      // eslint-disable-next-line react-hooks/immutability -- Cloudscape calls this handler only after useCollection has returned its actions.
      noMatch: <NoMatchState onClearFilter={() => actions.setFiltering("")} />,
    },
    sorting: { defaultState: { sortingColumn: columns[1] } },
    pagination: { pageSize: preferences.pageSize },
  });

  const powerItems: ButtonDropdownProps.Item[] = [
    { id: "start", text: t("containers.list.start"), disabled: !canStart },
    { id: "shutdown", text: t("containers.list.shutdown"), disabled: !allRunning },
    { id: "reboot", text: t("containers.list.reboot"), disabled: !allRunning },
    { id: "stop", text: t("containers.list.stop"), disabled: !allRunning },
  ];
  const resourceItems: ButtonDropdownProps.Item[] = [
    { id: "clone", text: t("containers.list.clone"), disabled: !single },
    { id: "migrate", text: t("containers.list.migrate"), disabled: !single },
    { id: "template", text: t("containers.list.convertToTemplate"), disabled: !single || !allStopped || isTemplate(single) },
    { id: "delete", text: t("containers.list.delete"), disabled: !allStopped },
  ];

  const counter = selectedItems.length ? `(${selectedItems.length}/${containers.length})` : `(${containers.length})`;
  const matchCount = filteredItemsCount ?? containers.length;
  const loadError = error ? (
    <Alert
      type="error"
      header={t("containers.list.loadErrorTitle")}
      action={<Button onClick={() => void loadContainers()} loading={refreshing}>{t("containers.list.retry")}</Button>}
    >
      {error}
    </Alert>
  ) : null;
  const deleteHeader = selectedItems.length > 1
    ? formatMessage(t("containers.list.deleteModal.headerMany"), { count: selectedItems.length })
    : t("containers.list.deleteModal.headerOne");

  return (
    <>
      <GuestPowerConfirmation
        action={pendingPowerAction}
        guests={selectedItems}
        busy={busy}
        onDismiss={() => setPendingPowerAction(null)}
        onConfirm={() => { if (pendingPowerAction) void runPowerAction(pendingPowerAction); }}
      />
      <DeleteModal
        visible={openAction === "delete"}
        header={deleteHeader}
        resourceNames={selectedItems.map(containerLabel)}
        consequences={t("containers.list.deleteModal.consequences")}
        requireConfirmation
        loading={actionLoading === "delete"}
        onDismiss={() => setOpenAction(null)}
        onConfirm={() => void runDelete()}
      />
      <CloneContainerModal container={openAction === "clone" ? single : null} onDismiss={() => setOpenAction(null)} onDone={onResourceActionDone} />
      <MigrateContainerModal container={openAction === "migrate" ? single : null} onDismiss={() => setOpenAction(null)} onDone={onResourceActionDone} />
      <ConvertToTemplateModal container={openAction === "template" ? single : null} onDismiss={() => setOpenAction(null)} onDone={onResourceActionDone} />
      <SpaceBetween size="m">
        {error && containers.length ? loadError : null}
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={columns}
          columnDisplay={preferences.contentDisplay}
          trackBy="vmid"
          variant="full-page"
          stickyHeader
          resizableColumns
          enableKeyboardNavigation
          selectionType="multi"
          selectedItems={selectedItems}
          onSelectionChange={({ detail }) => { if (!busy) setSelectedItems(detail.selectedItems); }}
          isItemDisabled={() => busy}
          ariaLabels={{
            tableLabel: t("containers.list.aria.tableLabel"),
            selectionGroupLabel: t("containers.list.aria.selectionGroupLabel"),
            allItemsSelectionLabel: () => t("containers.list.aria.selectAll"),
            itemSelectionLabel: (_, item) => formatMessage(t("containers.list.aria.selectItem"), { name: item.name || item.vmid }),
          }}
          loading={!loaded}
          loadingText={t("containers.list.loading")}
          empty={error && !containers.length ? loadError : collectionProps.empty}
          wrapLines={preferences.wrapLines}
          stripedRows={preferences.stripedRows}
          contentDensity={preferences.contentDensity}
          header={
            <Header
              variant="awsui-h1-sticky"
              counter={loaded ? counter : undefined}
              description={t("containers.list.description")}
              info={<InfoLink helpId="containers.list" />}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button iconName="refresh" ariaLabel={t("containers.list.refresh")} loading={refreshing && loaded} disabled={busy} onClick={() => void loadContainers()} />
                  <Button disabled={!canConnect} onClick={() => { if (single) router.push(`/containers/${single.vmid}/console`); }}>
                    {t("containers.list.connect")}
                  </Button>
                  <ButtonDropdown
                    items={powerItems}
                    disabled={!hasSelection || busy}
                    loading={actionLoading !== null && actionLoading !== "delete"}
                    onItemClick={({ detail }) => requestPowerAction(detail.id as GuestPowerAction)}
                  >
                    {t("containers.list.containerState")}
                  </ButtonDropdown>
                  <ButtonDropdown
                    items={resourceItems}
                    disabled={!hasSelection || busy}
                    loading={actionLoading === "delete"}
                    onItemClick={({ detail }) => setOpenAction(detail.id as ResourceAction)}
                  >
                    {t("containers.list.actions")}
                  </ButtonDropdown>
                  <Button variant="primary" onClick={() => router.push("/containers/create")}>
                    {t("containers.list.createContainer")}
                  </Button>
                </SpaceBetween>
              }
            >
              {t("containers.list.title")}
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder={t("containers.list.findPlaceholder")}
              filteringAriaLabel={t("containers.list.findAriaLabel")}
              countText={matchCount === 1 ? t("containers.list.matchOne") : formatMessage(t("containers.list.matchCount"), { count: matchCount })}
            />
          }
          pagination={<Pagination {...paginationProps} />}
          preferences={
            <CollectionPreferences
              title={t("containers.list.preferences.title")}
              confirmLabel={t("containers.list.preferences.confirm")}
              cancelLabel={t("containers.list.preferences.cancel")}
              preferences={preferences}
              onConfirm={({ detail }) => savePreferences({
                pageSize: detail.pageSize ?? preferences.pageSize,
                wrapLines: detail.wrapLines ?? preferences.wrapLines,
                stripedRows: detail.stripedRows ?? preferences.stripedRows,
                contentDensity: detail.contentDensity ?? preferences.contentDensity,
                contentDisplay: detail.contentDisplay ?? preferences.contentDisplay,
              } satisfies TablePreferences)}
              pageSizePreference={{ title: t("containers.list.preferences.pageSize"), options: pageSizeOptions(t) }}
              wrapLinesPreference={{ label: t("containers.list.preferences.wrapLines"), description: t("containers.list.preferences.wrapLinesDescription") }}
              stripedRowsPreference={{ label: t("containers.list.preferences.stripedRows"), description: t("containers.list.preferences.stripedRowsDescription") }}
              contentDensityPreference={{ label: t("containers.list.preferences.contentDensity"), description: t("containers.list.preferences.contentDensityDescription") }}
              contentDisplayPreference={{
                title: t("containers.list.preferences.columns"),
                description: t("containers.list.preferences.columnsDescription"),
                options: contentDisplayOptions(t),
              }}
            />
          }
        />
      </SpaceBetween>
    </>
  );
}
