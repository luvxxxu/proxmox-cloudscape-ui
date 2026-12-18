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
import PropertyFilter from "@cloudscape-design/components/property-filter";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { EmptyState, NoMatchState, formatMessage } from "@/app/components/collection-states";
import DeleteModal from "@/app/components/delete-modal";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { useSettings } from "@/app/components/settings-context";
import { GuestPowerConfirmation, type GuestPowerAction } from "@/app/lib/guest-power-confirmation";
import { requestResource, useResourceTaskRefresh } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import CloneVmModal from "./_components/clone-vm-modal";
import ConvertTemplateModal from "./_components/convert-template-modal";
import MigrateVmModal from "./_components/migrate-vm-modal";
import { useStoredPreferences } from "./_components/use-stored-preferences";
import {
  PAGE_SIZE_OPTIONS,
  defaultPreferences,
  parsePreferences,
  toVmRow,
  useVmTableConfig,
  type VmResource,
  type VmRow,
} from "./_components/vm-table-config";

const PREFERENCES_KEY = "pve-vms-table-preferences";

type VmDialog = { kind: "clone" | "migrate" | "template"; vm: VmRow };

function guestLabel(vm: VmRow) {
  return vm.name ? `${vm.name} (${vm.vmid})` : String(vm.vmid);
}

export default function VirtualMachinesPage() {
  usePageHelp("vms.list");
  const router = useRouter();
  const { t } = useTranslation();
  const { confirmPowerActions, pageSize, tableDensity, showVmTags } = useSettings();
  const { addError, trackTask } = useNotifications();
  const [vms, setVms] = useState<VmRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<GuestPowerAction | "delete" | null>(null);
  const [pendingPowerAction, setPendingPowerAction] = useState<GuestPowerAction | null>(null);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [dialog, setDialog] = useState<VmDialog | null>(null);

  const [storedPreferences, savePreferences] = useStoredPreferences(PREFERENCES_KEY);
  const preferences = useMemo(
    () => parsePreferences(storedPreferences, defaultPreferences(pageSize, tableDensity, showVmTags)),
    [storedPreferences, pageSize, tableDensity, showVmTags],
  );
  const { columnDefinitions, contentDisplayOptions, filteringProperties, statusLabel } = useVmTableConfig(t);

  const loadVms = useCallback(async () => {
    try {
      setRefreshing(true);
      const resources = await requestResource<Array<VmResource & { type: string }>>("/api/proxmox/cluster/resources?type=vm");
      setVms((resources ?? []).filter((guest) => guest.type === "qemu").sort((a, b) => a.vmid - b.vmid).map(toVmRow));
      setError(null);
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : t("vms.failedToLoadGeneric"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [t]);

  useResourceTaskRefresh(loadVms);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Start the external API request and its loading indicator when this view mounts.
    void loadVms();
  }, [loadVms]);

  const { items, actions, collectionProps, propertyFilterProps, filteredItemsCount, paginationProps } = useCollection(vms, {
    propertyFiltering: { filteringProperties },
    sorting: { defaultState: { sortingColumn: columnDefinitions[1] } },
    pagination: { pageSize: preferences.pageSize },
    selection: { trackBy: "vmid" },
  });

  // Keep the selection in sync with the latest data so that action availability reflects the current status.
  const vmsById = useMemo(() => new Map(vms.map((vm) => [vm.vmid, vm])), [vms]);
  const selectedItems = useMemo(
    () => (collectionProps.selectedItems ?? []).flatMap((item) => vmsById.get(item.vmid) ?? []),
    [collectionProps.selectedItems, vmsById],
  );

  const busy = actionLoading !== null;
  const count = selectedItems.length;
  const hasSelection = count > 0;
  const single = count === 1 ? selectedItems[0] : null;
  const allStopped = hasSelection && selectedItems.every((vm) => vm.status === "stopped");
  const allRunning = hasSelection && selectedItems.every((vm) => vm.status === "running");
  const canStart = allStopped && selectedItems.every((vm) => vm.template !== 1);
  const canConnect = !!single && single.status === "running" && !busy;
  const canConvert = !!single && single.status === "stopped" && single.template !== 1;

  const runPowerAction = useCallback(async (action: GuestPowerAction) => {
    if (!selectedItems.length) return;
    setActionLoading(action);
    const results = await Promise.allSettled(selectedItems.map(async (vm) => {
      const upid = await requestResource<string>(`/api/proxmox/nodes/${encodeURIComponent(vm.node)}/qemu/${vm.vmid}/status/${action}`, { method: "POST" });
      if (upid) trackTask(upid, vm.node, `${action} ${vm.vmid}`);
    }));
    const failures = results.flatMap((result, index) => result.status === "rejected" ? [`${selectedItems[index].vmid}: ${result.reason instanceof Error ? result.reason.message : String(result.reason)}`] : []);
    if (failures.length) addError(failures.join("; "));
    setPendingPowerAction(null);
    await loadVms();
    setActionLoading(null);
  }, [selectedItems, trackTask, addError, loadVms]);

  const requestPowerAction = (action: GuestPowerAction) => {
    if (!confirmPowerActions && action !== "stop") void runPowerAction(action);
    else setPendingPowerAction(action);
  };

  const runDelete = async () => {
    if (!selectedItems.length) return;
    const targets = selectedItems;
    try {
      setActionLoading("delete");
      const results = await Promise.allSettled(targets.map(async (vm) => {
        const upid = await requestResource<string>(`/api/proxmox/nodes/${encodeURIComponent(vm.node)}/qemu/${vm.vmid}`, { method: "DELETE" });
        if (upid) trackTask(upid, vm.node, `Delete ${vm.vmid}`);
      }));
      const failedItems = targets.filter((_, index) => results[index].status === "rejected");
      if (failedItems.length) {
        for (const [index, result] of results.entries()) {
          if (result.status === "rejected") addError(`${targets[index].vmid}: ${result.reason instanceof Error ? result.reason.message : String(result.reason)}`);
        }
        actions.setSelectedItems(failedItems);
        await loadVms();
        return;
      }
      actions.setSelectedItems([]);
      setDeleteVisible(false);
      await loadVms();
    } catch (deleteError) {
      addError(deleteError instanceof Error ? deleteError.message : t("vms.failedToDelete"));
    } finally {
      setActionLoading(null);
    }
  };

  const reasonUnless = (allowed: boolean, reasonKey: string) => (allowed ? undefined : t(reasonKey));
  const powerItems: ButtonDropdownProps.Item[] = [
    { id: "start", text: t("vms.list.start"), disabled: !canStart, disabledReason: reasonUnless(canStart, "vms.list.reasons.start") },
    { id: "shutdown", text: t("vms.list.shutDown"), disabled: !allRunning, disabledReason: reasonUnless(allRunning, "vms.list.reasons.running") },
    { id: "reboot", text: t("vms.list.reboot"), disabled: !allRunning, disabledReason: reasonUnless(allRunning, "vms.list.reasons.running") },
    { id: "stop", text: t("vms.list.forceStop"), disabled: !allRunning, disabledReason: reasonUnless(allRunning, "vms.list.reasons.running") },
  ];
  const actionItems: ButtonDropdownProps.Item[] = [
    { id: "clone", text: t("vms.list.clone.action"), disabled: !single, disabledReason: reasonUnless(!!single, "vms.list.reasons.one") },
    { id: "migrate", text: t("vms.list.migrate.action"), disabled: !single, disabledReason: reasonUnless(!!single, "vms.list.reasons.one") },
    { id: "template", text: t("vms.list.template.action"), disabled: !canConvert, disabledReason: reasonUnless(canConvert, "vms.list.reasons.convert") },
    { id: "delete", text: t("vms.list.delete.action"), disabled: !allStopped, disabledReason: reasonUnless(allStopped, "vms.list.reasons.delete") },
  ];

  const onActionClick = (id: string) => {
    if (id === "delete") setDeleteVisible(true);
    else if (single && (id === "clone" || id === "migrate" || id === "template")) setDialog({ kind: id, vm: single });
  };
  const closeDialog = () => setDialog(null);
  const dialogSubmitted = () => {
    setDialog(null);
    void loadVms();
  };

  const filteringOptions = useMemo(
    () => (propertyFilterProps.filteringOptions ?? []).map((option) => (option.propertyKey === "state" ? { ...option, label: statusLabel(option.value) } : option)),
    [propertyFilterProps.filteringOptions, statusLabel],
  );
  const filtered = propertyFilterProps.query.tokens.length > 0 || (propertyFilterProps.query.tokenGroups?.length ?? 0) > 0;
  const matchCount = filteredItemsCount ?? vms.length;
  const createVm = () => router.push("/vms/create");

  return (
    <SpaceBetween size="m">
      {error && (
        <Alert
          type="error"
          header={t("vms.list.loadError")}
          action={<Button onClick={() => void loadVms()} loading={refreshing}>{t("common.retry")}</Button>}
        >
          {error}
        </Alert>
      )}
      <Table
        {...collectionProps}
        items={items}
        selectedItems={selectedItems}
        onSelectionChange={(event) => { if (!busy) collectionProps.onSelectionChange?.(event); }}
        isItemDisabled={() => busy}
        selectionType="multi"
        trackBy="vmid"
        columnDefinitions={columnDefinitions}
        columnDisplay={preferences.contentDisplay}
        variant="full-page"
        stickyHeader
        stickyColumns={{ first: 1 }}
        resizableColumns
        enableKeyboardNavigation
        loading={loading}
        loadingText={t("vms.list.loading")}
        wrapLines={preferences.wrapLines}
        stripedRows={preferences.stripedRows}
        contentDensity={preferences.contentDensity}
        ariaLabels={{
          allItemsSelectionLabel: () => t("vms.list.aria.selectAll"),
          itemSelectionLabel: (_, item) => formatMessage(t("vms.list.aria.selectOne"), { name: guestLabel(item) }),
          selectionGroupLabel: t("vms.list.aria.selectionGroup"),
          tableLabel: t("vms.list.title"),
        }}
        renderAriaLive={({ firstIndex, lastIndex, totalItemsCount }) => formatMessage(t("vms.list.aria.live"), { first: firstIndex, last: lastIndex, total: totalItemsCount ?? vms.length })}
        empty={filtered
          ? <NoMatchState onClearFilter={() => actions.setPropertyFiltering({ tokens: [], operation: "and" })} />
          : <EmptyState title={t("vms.list.emptyTitle")} description={t("vms.list.emptyDescription")} action={<Button onClick={createVm}>{t("vms.list.createVm")}</Button>} />}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={hasSelection ? `(${count}/${vms.length})` : `(${vms.length})`}
            description={t("vms.list.description")}
            info={<InfoLink helpId="vms.list" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("vms.list.refresh")} loading={refreshing && !loading} disabled={busy} onClick={() => void loadVms()} />
                <Button
                  disabled={!canConnect}
                  disabledReason={busy ? undefined : t("vms.list.reasons.connect")}
                  onClick={() => { if (single) router.push(`/vms/${single.vmid}/console`); }}
                >
                  {t("vms.list.connect")}
                </Button>
                <ButtonDropdown
                  items={powerItems}
                  disabled={!hasSelection || busy}
                  disabledReason={busy ? undefined : t("vms.list.reasons.none")}
                  loading={busy && actionLoading !== "delete"}
                  loadingText={t("vms.list.vmState")}
                  onItemClick={({ detail }) => requestPowerAction(detail.id as GuestPowerAction)}
                >
                  {t("vms.list.vmState")}
                </ButtonDropdown>
                <ButtonDropdown
                  items={actionItems}
                  disabled={!hasSelection || busy}
                  disabledReason={busy ? undefined : t("vms.list.reasons.none")}
                  onItemClick={({ detail }) => onActionClick(detail.id)}
                >
                  {t("vms.list.actions")}
                </ButtonDropdown>
                <Button variant="primary" href="/vms/create" onFollow={(event) => { event.preventDefault(); createVm(); }}>
                  {t("vms.list.createVm")}
                </Button>
              </SpaceBetween>
            }
          >
            {t("vms.list.title")}
          </Header>
        }
        filter={
          <PropertyFilter
            {...propertyFilterProps}
            filteringOptions={filteringOptions}
            filteringPlaceholder={t("vms.list.filter.placeholder")}
            filteringAriaLabel={t("vms.list.filter.placeholder")}
            countText={formatMessage(t(matchCount === 1 ? "vms.list.filter.oneMatch" : "vms.list.filter.matches"), { count: matchCount })}
            expandToViewport
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <CollectionPreferences
            preferences={preferences}
            onConfirm={({ detail }) => savePreferences({
              pageSize: detail.pageSize ?? preferences.pageSize,
              wrapLines: detail.wrapLines ?? preferences.wrapLines,
              stripedRows: detail.stripedRows ?? preferences.stripedRows,
              contentDensity: detail.contentDensity ?? preferences.contentDensity,
              contentDisplay: detail.contentDisplay ?? preferences.contentDisplay,
            })}
            pageSizePreference={{
              options: PAGE_SIZE_OPTIONS.map((value) => ({ value, label: formatMessage(t("vms.list.preferences.pageSizeOption"), { count: value }) })),
            }}
            wrapLinesPreference={{}}
            stripedRowsPreference={{}}
            contentDensityPreference={{}}
            contentDisplayPreference={{ options: contentDisplayOptions }}
          />
        }
      />
      <GuestPowerConfirmation
        action={pendingPowerAction}
        guests={selectedItems}
        busy={busy}
        onDismiss={() => setPendingPowerAction(null)}
        onConfirm={() => { if (pendingPowerAction) void runPowerAction(pendingPowerAction); }}
      />
      {deleteVisible && (
        <DeleteModal
          visible
          header={count === 1 ? t("vms.list.delete.headerOne") : formatMessage(t("vms.list.delete.headerMany"), { count })}
          resourceNames={selectedItems.map(guestLabel)}
          consequences={t("vms.list.delete.consequences")}
          requireConfirmation
          loading={actionLoading === "delete"}
          onDismiss={() => setDeleteVisible(false)}
          onConfirm={() => void runDelete()}
        />
      )}
      {dialog?.kind === "clone" && <CloneVmModal vm={dialog.vm} onDismiss={closeDialog} onSubmitted={dialogSubmitted} />}
      {dialog?.kind === "migrate" && <MigrateVmModal vm={dialog.vm} onDismiss={closeDialog} onSubmitted={dialogSubmitted} />}
      {dialog?.kind === "template" && <ConvertTemplateModal vm={dialog.vm} onDismiss={closeDialog} onSubmitted={dialogSubmitted} />}
    </SpaceBetween>
  );
}
