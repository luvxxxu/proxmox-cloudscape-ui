"use client";

import { type ReactNode, useMemo } from "react";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Header from "@cloudscape-design/components/header";
import Pagination from "@cloudscape-design/components/pagination";
import PropertyFilter, { type PropertyFilterProps } from "@cloudscape-design/components/property-filter";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { NoMatchState, formatMessage } from "@/app/components/collection-states";
import { useTranslation } from "@/app/lib/use-translation";
import { TablePreferences, usePersistentPreferences, type PreferenceColumn } from "./preferences";

export type CollectionColumn<T> = TableProps.ColumnDefinition<T> & {
  id: string;
  header: string;
  alwaysVisible?: boolean;
  defaultHidden?: boolean;
  /** Text the filter matches for this column. Defaults to the sorting field value. */
  filterText?: (item: T) => string;
};

export interface CollectionTableProps<T> {
  items: readonly T[];
  columns: CollectionColumn<T>[];
  trackBy: (item: T) => string;
  /** Short name of an item, used in selection labels for assistive technology. */
  itemLabel: (item: T) => string;
  loading: boolean;
  loadingText: string;
  /** localStorage key for persisted preferences. */
  preferencesKey: string;
  /** Template such as "{count} rules". */
  pageSizeLabel: string;
  title: string;
  description?: ReactNode;
  info?: ReactNode;
  actions?: ReactNode;
  filteringPlaceholder: string;
  /** Empty state shown when the collection has no items. */
  empty: ReactNode;
  /** "full-page" for table view pages, "container" for tables inside details pages. */
  variant?: "full-page" | "container";
  selectionType?: "single" | "multi";
  selectedItems?: T[];
  onSelectionChange?: (items: T[]) => void;
  defaultSortingColumn?: string;
  defaultSortingDescending?: boolean;
  /**
   * Use a property filter instead of the text filter. Each property key must be a string field of the
   * items; free text matches every listed property.
   */
  filteringProperties?: PropertyFilterProps.FilteringProperty[];
}

/** Initial width for resizable columns that don't set one, so headers aren't cut off. */
function initialWidth(header: string): number {
  return Math.min(Math.max(Math.round(header.length * 8.5) + 64, 112), 240);
}

function defaultFilterText<T>(column: CollectionColumn<T>, item: T): string {
  if (column.filterText) return column.filterText(item);
  if (!column.sortingField) return "";
  const value = (item as Record<string, unknown>)[column.sortingField];
  return value === undefined || value === null ? "" : String(value);
}

/**
 * Cloudscape table view: header with counter, info link, and actions; text filter with match count;
 * sorting; pagination; persisted preferences; selection; and empty and no-match states.
 */
export function CollectionTable<T>({
  items, columns, trackBy, itemLabel, loading, loadingText, preferencesKey, pageSizeLabel,
  title, description, info, actions, filteringPlaceholder, empty, variant = "full-page",
  selectionType, selectedItems, onSelectionChange, defaultSortingColumn, defaultSortingDescending, filteringProperties,
}: CollectionTableProps<T>) {
  const { t } = useTranslation();
  const preferenceColumns = useMemo<PreferenceColumn[]>(
    () => columns.map((column) => ({ id: column.id, label: column.header, alwaysVisible: column.alwaysVisible, defaultHidden: column.defaultHidden })),
    [columns],
  );
  const [preferences, setPreferences] = usePersistentPreferences(preferencesKey, preferenceColumns);
  const columnDefinitions = useMemo<CollectionColumn<T>[]>(
    () => columns.map((column) => (column.width !== undefined ? column : { ...column, width: initialWidth(column.header) })),
    [columns],
  );
  const sortingColumn = columns.find((column) => column.id === defaultSortingColumn) ?? columns[0];

  const { items: pageItems, actions: collectionActions, collectionProps, filterProps, propertyFilterProps, filteredItemsCount, paginationProps } = useCollection(items as T[], {
    filtering: filteringProperties ? undefined : {
      filteringFunction: (item, filteringText) => {
        const query = filteringText.trim().toLowerCase();
        if (!query) return true;
        return columns.some((column) => defaultFilterText(column, item).toLowerCase().includes(query));
      },
    },
    propertyFiltering: filteringProperties ? { filteringProperties } : undefined,
    sorting: { defaultState: { sortingColumn, isDescending: defaultSortingDescending } },
    pagination: { pageSize: preferences.pageSize },
  });

  const selectedCount = selectedItems?.length ?? 0;
  const counter = selectedCount ? `(${selectedCount}/${items.length})` : `(${items.length})`;
  const matches = filteredItemsCount ?? items.length;
  const fullPage = variant === "full-page";
  const filtering = filteringProperties ? propertyFilterProps.query.tokens.length > 0 || !!propertyFilterProps.query.tokenGroups?.length : !!filterProps.filteringText;
  const clearFilter = () => (filteringProperties ? collectionActions.setPropertyFiltering({ tokens: [], operation: "and" }) : collectionActions.setFiltering(""));
  const countText = formatMessage(t(matches === 1 ? "cluster.table.match" : "cluster.table.matches"), { count: matches });

  return (
    <Table<T>
      {...collectionProps}
      items={pageItems}
      columnDefinitions={columnDefinitions}
      trackBy={trackBy}
      variant={fullPage ? "full-page" : "container"}
      stickyHeader={fullPage}
      resizableColumns
      enableKeyboardNavigation
      loading={loading}
      loadingText={loadingText}
      selectionType={selectionType}
      selectedItems={selectionType ? selectedItems : undefined}
      onSelectionChange={selectionType && onSelectionChange ? ({ detail }) => onSelectionChange(detail.selectedItems) : undefined}
      ariaLabels={selectionType ? {
        selectionGroupLabel: t("cluster.table.selectionGroup"),
        allItemsSelectionLabel: () => t("cluster.table.selectAll"),
        itemSelectionLabel: (_, item) => formatMessage(t("cluster.table.selectItem"), { name: itemLabel(item) }),
      } : undefined}
      wrapLines={preferences.wrapLines}
      stripedRows={preferences.stripedRows}
      contentDensity={preferences.contentDensity}
      columnDisplay={preferences.contentDisplay}
      empty={filtering ? <NoMatchState onClearFilter={clearFilter} /> : empty}
      header={
        <Header variant={fullPage ? "awsui-h1-sticky" : "h2"} counter={counter} description={description} info={info} actions={actions}>
          {title}
        </Header>
      }
      filter={filteringProperties ? (
        <PropertyFilter
          {...propertyFilterProps}
          filteringPlaceholder={filteringPlaceholder}
          filteringAriaLabel={filteringPlaceholder}
          countText={filtering ? countText : undefined}
          expandToViewport
        />
      ) : (
        <TextFilter
          {...filterProps}
          filteringPlaceholder={filteringPlaceholder}
          filteringAriaLabel={filteringPlaceholder}
          filteringClearAriaLabel={t("common.clearFilter")}
          countText={countText}
        />
      )}
      pagination={<Pagination {...paginationProps} />}
      preferences={<TablePreferences preferences={preferences} onChange={setPreferences} columns={preferenceColumns} pageSizeLabel={pageSizeLabel} />}
    />
  );
}
