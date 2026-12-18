"use client";

import { useResourceTaskRefresh } from "@/app/lib/resource-request";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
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
import { EmptyState, NoMatchState, valueOrDash } from "@/app/components/collection-states";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import { TablePreferencesModal, collectionCounter, matchCountText, usePersistedPreferences, useSearchParamFilter, type TablePreferences } from "../storage/_components/collection-utils";
import { usePoolActions } from "./_components/pool-actions";
import { countMembers, loadPools, type PoolRecord } from "./_components/pool-data";

const DEFAULT_PREFERENCES: TablePreferences = {
  pageSize: 20,
  wrapLines: false,
  stripedRows: false,
  contentDensity: "comfortable",
  contentDisplay: [
    { id: "poolid", visible: true },
    { id: "comment", visible: true },
    { id: "members", visible: true },
    { id: "guests", visible: true },
    { id: "storage", visible: true },
  ],
};

export default function PoolsPage() {
  const { t } = useTranslation();
  const router = useRouter();
  usePageHelp("pools.list");

  const [pools, setPools] = useState<PoolRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preferences, setPreferences] = usePersistedPreferences("pools", DEFAULT_PREFERENCES);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setPools(await loadPools());
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t("pools.failedToLoad"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useResourceTaskRefresh(loadData);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Start the external API request and its loading indicator when this view mounts.
    void loadData();
  }, [loadData]);

  const { openCreate, openEdit, openDelete, modals } = usePoolActions({ onChanged: loadData });

  const columnDefinitions = useMemo<TableProps.ColumnDefinition<PoolRecord>[]>(() => [
    {
      id: "poolid",
      header: t("pools.columns.name"),
      cell: (pool) => <AppLink href={`/pools/${encodeURIComponent(pool.poolid)}`}>{pool.poolid}</AppLink>,
      sortingField: "poolid",
      isRowHeader: true,
      minWidth: 180,
    },
    { id: "comment", header: t("pools.comment"), cell: (pool) => valueOrDash(pool.comment.trim()), sortingField: "comment", minWidth: 240 },
    { id: "members", header: t("pools.members"), cell: (pool) => pool.members.length, sortingComparator: (a, b) => a.members.length - b.members.length, minWidth: 110 },
    { id: "guests", header: t("pools.columns.guests"), cell: (pool) => countMembers(pool).guests, sortingComparator: (a, b) => countMembers(a).guests - countMembers(b).guests, minWidth: 160 },
    { id: "storage", header: t("pools.storage"), cell: (pool) => countMembers(pool).storage, sortingComparator: (a, b) => countMembers(a).storage - countMembers(b).storage, minWidth: 110 },
  ], [t]);

  const { actions, items, collectionProps, filterProps, filteredItemsCount, paginationProps } = useCollection(pools, {
    filtering: {
      filteringFunction: (item, filteringText) => {
        const query = filteringText.trim().toLowerCase();
        if (!query) return true;
        return [
          item.poolid,
          item.comment,
          ...item.members.flatMap((member) => [member.id, member.node ?? "", member.name ?? "", member.storage ?? ""]),
        ].some((value) => value.toLowerCase().includes(query));
      },
      empty: (
        <EmptyState
          title={t("pools.noPools")}
          description={t("pools.emptyDescription")}
          action={<Button onClick={openCreate}>{t("pools.createPool")}</Button>}
        />
      ),
      // eslint-disable-next-line react-hooks/immutability -- Cloudscape calls this event handler only after useCollection has returned its actions.
      noMatch: <NoMatchState onClearFilter={() => actions.setFiltering("")} />,
    },
    sorting: { defaultState: { sortingColumn: columnDefinitions[0] } },
    pagination: { pageSize: preferences.pageSize },
    selection: { trackBy: "poolid" },
  });

  useSearchParamFilter(actions.setFiltering);

  const selected = collectionProps.selectedItems?.[0];

  return (
    <SpaceBetween size="m">
      {error ? (
        <Alert type="error" header={t("pools.failedToLoad")} action={<Button onClick={() => void loadData()}>{t("common.retry")}</Button>}>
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
        trackBy="poolid"
        loading={loading && pools.length === 0}
        loadingText={t("pools.loadingPools")}
        wrapLines={preferences.wrapLines}
        stripedRows={preferences.stripedRows}
        contentDensity={preferences.contentDensity}
        ariaLabels={{
          selectionGroupLabel: t("pools.selectionGroupLabel"),
          itemSelectionLabel: (_, pool) => pool.poolid,
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={collectionCounter(collectionProps.selectedItems?.length ?? 0, pools.length)}
            description={t("pools.listDescription")}
            info={<InfoLink helpId="pools.list" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("pools.refreshAriaLabel")} loading={loading && pools.length > 0} onClick={() => void loadData()} />
                <ButtonDropdown
                  disabled={!selected}
                  items={[
                    { id: "members", text: t("pools.manageMembersAction") },
                    { id: "edit", text: t("common.edit") },
                    {
                      id: "delete",
                      text: t("common.delete"),
                      disabled: (selected?.members.length ?? 0) > 0,
                      disabledReason: t("pools.deleteDisabledReason"),
                    },
                  ]}
                  onItemClick={({ detail }) => {
                    if (!selected) return;
                    if (detail.id === "members") router.push(`/pools/${encodeURIComponent(selected.poolid)}`);
                    if (detail.id === "edit") openEdit(selected);
                    if (detail.id === "delete") openDelete(selected);
                  }}
                >
                  {t("common.actions")}
                </ButtonDropdown>
                <Button variant="primary" onClick={openCreate}>{t("pools.createPool")}</Button>
              </SpaceBetween>
            }
          >
            {t("pools.pageTitle")}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={t("pools.findPools")}
            filteringAriaLabel={t("pools.findPools")}
            countText={matchCountText(t, "pools", filteredItemsCount ?? 0)}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferencesModal
            preferences={preferences}
            onConfirm={setPreferences}
            pageSizeOptions={[
              { value: 10, label: t("pools.poolsCount10") },
              { value: 20, label: t("pools.poolsCount20") },
              { value: 50, label: t("pools.poolsCount50") },
            ]}
            columnOptions={[
              { id: "poolid", label: t("pools.columns.name"), alwaysVisible: true },
              { id: "comment", label: t("pools.comment") },
              { id: "members", label: t("pools.members") },
              { id: "guests", label: t("pools.columns.guests") },
              { id: "storage", label: t("pools.storage") },
            ]}
          />
        }
      />
      {modals}
    </SpaceBetween>
  );
}
