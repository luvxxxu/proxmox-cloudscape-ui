"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import Pagination from "@cloudscape-design/components/pagination";
import ProgressBar from "@cloudscape-design/components/progress-bar";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import AppLink from "@/app/components/app-link";
import { EMPTY_VALUE, EmptyState, NoMatchState, formatMessage } from "@/app/components/collection-states";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { formatResourceBytes as formatBytes } from "@/app/lib/resource-api";
import { useResourceTaskRefresh } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { TablePreferencesModal, collectionCounter, matchCountText, usePersistedPreferences, useSearchParamFilter, type TablePreferences } from "./_components/collection-utils";
import { useStorageActions } from "./_components/storage-actions";
import { StorageStatus } from "./_components/storage-status";
import { contentList, loadNodeStorage, storageTypeLabel, summarizeStorage, usagePercent, type StorageSummary } from "./_components/storage-data";

const DEFAULT_PREFERENCES: TablePreferences = {
  pageSize: 20,
  wrapLines: false,
  stripedRows: false,
  contentDensity: "comfortable",
  contentDisplay: [
    { id: "storage", visible: true },
    { id: "type", visible: true },
    { id: "content", visible: true },
    { id: "nodes", visible: true },
    { id: "shared", visible: true },
    { id: "status", visible: true },
    { id: "usage", visible: true },
    { id: "used", visible: false },
    { id: "avail", visible: false },
    { id: "total", visible: false },
  ],
};

export default function StoragePage() {
  const router = useRouter();
  const { t } = useTranslation();
  usePageHelp("storage.list");

  const [storages, setStorages] = useState<StorageSummary[]>([]);
  const [nodeNames, setNodeNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preferences, setPreferences] = usePersistedPreferences("storage", DEFAULT_PREFERENCES);

  const loadStorages = useCallback(async () => {
    try {
      setLoading(true);
      const result = await loadNodeStorage();
      setStorages(summarizeStorage(result.entries));
      setNodeNames(result.nodes.map((node) => node.node));
      setError(result.errors.length ? result.errors.join("; ") : null);
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : t("storage.failedToLoad"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useResourceTaskRefresh(loadStorages);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Start the external API request and its loading indicator when this view mounts.
    void loadStorages();
  }, [loadStorages]);

  const { openCreate, openEdit, openDelete, loadingEdit, modals } = useStorageActions({ nodeNames, onChanged: loadStorages });

  const columnDefinitions = useMemo<TableProps.ColumnDefinition<StorageSummary>[]>(() => [
    {
      id: "storage",
      header: t("storage.columns.name"),
      cell: (item) => <AppLink href={`/storage/${encodeURIComponent(item.storage)}`}>{item.storage}</AppLink>,
      sortingField: "storage",
      isRowHeader: true,
      width: 150, minWidth: 120,
    },
    {
      id: "type",
      header: t("storage.type"),
      cell: (item) => storageTypeLabel(item.type, t),
      sortingComparator: (a, b) => storageTypeLabel(a.type, t).localeCompare(storageTypeLabel(b.type, t)),
      width: 130, minWidth: 100,
    },
    {
      id: "content",
      header: t("storage.content"),
      cell: (item) => contentList(item.content, t) || EMPTY_VALUE,
      width: 190, minWidth: 140,
    },
    {
      id: "nodes",
      header: t("storage.nodes"),
      cell: (item) => item.nodes.map((entry) => entry.node).join(", ") || EMPTY_VALUE,
      width: 160, minWidth: 100,
    },
    {
      id: "shared",
      header: t("storage.columns.shared"),
      cell: (item) => (item.shared ? t("common.yes") : t("common.no")),
      sortingComparator: (a, b) => Number(a.shared) - Number(b.shared),
      width: 110, minWidth: 90,
    },
    {
      id: "status",
      header: t("common.status"),
      cell: (item) => <StorageStatus summary={item} />,
      sortingComparator: (a, b) => a.state.localeCompare(b.state),
      width: 130, minWidth: 120,
    },
    {
      id: "usage",
      header: t("common.usage"),
      cell: (item) => item.fraction === undefined ? EMPTY_VALUE : (
        <ProgressBar
          value={usagePercent(item.fraction)}
          additionalInfo={formatMessage(t("storage.usageOf"), { used: formatBytes(item.used), total: formatBytes(item.total) })}
          ariaLabel={formatMessage(t("storage.usageAriaLabel"), { name: item.storage })}
        />
      ),
      sortingComparator: (a, b) => (a.fraction ?? -1) - (b.fraction ?? -1),
      width: 200, minWidth: 160,
    },
    {
      id: "used",
      header: t("storage.used"),
      cell: (item) => formatBytes(item.used),
      sortingComparator: (a, b) => (a.used ?? 0) - (b.used ?? 0),
      width: 110, minWidth: 90,
    },
    {
      id: "avail",
      header: t("storage.available"),
      cell: (item) => formatBytes(item.avail),
      sortingComparator: (a, b) => (a.avail ?? 0) - (b.avail ?? 0),
      width: 110, minWidth: 90,
    },
    {
      id: "total",
      header: t("storage.total"),
      cell: (item) => formatBytes(item.total),
      sortingComparator: (a, b) => (a.total ?? 0) - (b.total ?? 0),
      width: 110, minWidth: 90,
    },
  ], [t]);

  const { actions, items, collectionProps, filterProps, filteredItemsCount, paginationProps } = useCollection(storages, {
    filtering: {
      filteringFunction: (item, filteringText) => {
        const query = filteringText.trim().toLowerCase();
        if (!query) return true;
        return [
          item.storage,
          item.type,
          storageTypeLabel(item.type, t),
          item.content.join(","),
          contentList(item.content, t),
          ...item.nodes.map((entry) => entry.node),
        ].some((value) => value.toLowerCase().includes(query));
      },
      empty: (
        <EmptyState
          title={t("storage.noStorage")}
          description={t("storage.emptyDescription")}
          action={<Button onClick={openCreate}>{t("storage.addStorage")}</Button>}
        />
      ),
      // eslint-disable-next-line react-hooks/immutability -- Cloudscape calls this event handler only after useCollection has returned its actions.
      noMatch: <NoMatchState onClearFilter={() => actions.setFiltering("")} />,
    },
    sorting: { defaultState: { sortingColumn: columnDefinitions[0] } },
    pagination: { pageSize: preferences.pageSize },
    selection: { trackBy: "storage" },
  });

  useSearchParamFilter(actions.setFiltering);

  const selected = collectionProps.selectedItems?.[0];

  return (
    <SpaceBetween size="m">
      {error ? (
        <Alert
          type="error"
          header={t("storage.failedToLoad")}
          action={<Button onClick={() => void loadStorages()}>{t("common.retry")}</Button>}
        >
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
        trackBy="storage"
        loading={loading && storages.length === 0}
        loadingText={t("storage.loadingStorage")}
        wrapLines={preferences.wrapLines}
        stripedRows={preferences.stripedRows}
        contentDensity={preferences.contentDensity}
        ariaLabels={{
          selectionGroupLabel: t("storage.selectionGroupLabel"),
          itemSelectionLabel: (_, item) => item.storage,
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={collectionCounter(collectionProps.selectedItems?.length ?? 0, storages.length)}
            description={t("storage.listDescription")}
            info={<InfoLink helpId="storage.list" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("storage.refreshAriaLabel")} loading={loading && storages.length > 0} onClick={() => void loadStorages()} />
                <Button onClick={() => router.push("/storage/upload")}>{t("nav.uploadIsoTemplate")}</Button>
                <ButtonDropdown
                  disabled={!selected}
                  loading={loadingEdit !== null}
                  items={[
                    { id: "details", text: t("storage.viewDetails") },
                    { id: "edit", text: t("common.edit") },
                    { id: "delete", text: t("common.delete") },
                  ]}
                  onItemClick={({ detail }) => {
                    if (!selected) return;
                    if (detail.id === "details") router.push(`/storage/${encodeURIComponent(selected.storage)}`);
                    if (detail.id === "edit") void openEdit({ storage: selected.storage, type: selected.type, content: selected.content.join(",") });
                    if (detail.id === "delete") openDelete(selected.storage);
                  }}
                >
                  {t("common.actions")}
                </ButtonDropdown>
                <Button variant="primary" onClick={openCreate}>{t("storage.addStorage")}</Button>
              </SpaceBetween>
            }
          >
            {t("storage.storage")}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={t("storage.findStorage")}
            filteringAriaLabel={t("storage.findStorage")}
            countText={matchCountText(t, "storage", filteredItemsCount ?? 0)}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferencesModal
            preferences={preferences}
            onConfirm={setPreferences}
            pageSizeOptions={[
              { value: 10, label: t("storage.resourcesCount10") },
              { value: 20, label: t("storage.resourcesCount20") },
              { value: 50, label: t("storage.resourcesCount50") },
            ]}
            columnOptions={[
              { id: "storage", label: t("storage.columns.name"), alwaysVisible: true },
              { id: "type", label: t("storage.type") },
              { id: "content", label: t("storage.content") },
              { id: "nodes", label: t("storage.nodes") },
              { id: "shared", label: t("storage.columns.shared") },
              { id: "status", label: t("common.status") },
              { id: "usage", label: t("common.usage") },
              { id: "used", label: t("storage.used") },
              { id: "avail", label: t("storage.available") },
              { id: "total", label: t("storage.total") },
            ]}
          />
        }
      />
      {modals}
    </SpaceBetween>
  );
}
