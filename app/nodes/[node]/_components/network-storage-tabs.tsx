"use client";

import { useCollection } from "@cloudscape-design/collection-hooks";
import Header from "@cloudscape-design/components/header";
import ProgressBar from "@cloudscape-design/components/progress-bar";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { EMPTY_VALUE, EmptyState, formatMessage, NoMatchState, valueOrDash } from "@/app/components/collection-states";
import { InfoLink } from "@/app/components/page-meta";
import { ResourceStatus } from "@/app/components/resource-status";
import { useTranslation } from "@/app/lib/use-translation";
import { formatBytes, formatUsage, usagePercent } from "../../_components/format";
import type { PveNetwork, PveStorage } from "./types";

const NETWORK_TYPES = new Set(["eth", "bridge", "bond", "vlan", "alias", "OVSBridge", "OVSBond", "OVSPort", "OVSIntPort"]);

/** Network tab: the node's interfaces, bridges, bonds, and VLANs. */
export function NetworkTab({ interfaces }: { interfaces: PveNetwork[] }) {
  const { t } = useTranslation();
  const columns: TableProps.ColumnDefinition<PveNetwork>[] = [
    { id: "iface", header: t("common.name"), cell: ({ iface }) => iface, isRowHeader: true, sortingField: "iface" },
    { id: "type", header: t("nodeDetail.type"), minWidth: 160, cell: ({ type }) => (NETWORK_TYPES.has(type) ? t(`nodeDetail.networkList.types.${type}`) : valueOrDash(type)), sortingField: "type" },
    {
      id: "active",
      header: t("common.status"),
      cell: ({ active }) => <ResourceStatus kind="storage" status={active ? "active" : "inactive"} label={t(active ? "nodeDetail.networkList.active" : "nodeDetail.networkList.inactive")} />,
    },
    { id: "autostart", header: t("nodeDetail.networkList.autostart"), cell: ({ autostart }) => t(autostart ? "common.yes" : "common.no") },
    { id: "method", header: t("nodeDetail.method"), minWidth: 150, cell: ({ method, method6 }) => [method, method6].filter(Boolean).join(" / ") || EMPTY_VALUE },
    { id: "address", header: t("nodeDetail.networkList.ipv4"), minWidth: 170, cell: ({ cidr, address }) => valueOrDash(cidr ?? address) },
    { id: "address6", header: t("nodeDetail.networkList.ipv6"), minWidth: 190, cell: ({ cidr6 }) => valueOrDash(cidr6) },
    { id: "gateway", header: t("nodeDetail.gateway"), cell: ({ gateway }) => valueOrDash(gateway) },
    { id: "comments", header: t("nodeDetail.networkList.comment"), minWidth: 200, cell: ({ comments }) => valueOrDash(comments) },
  ];
  const { items, actions, collectionProps, filterProps, filteredItemsCount } = useCollection(interfaces, {
    filtering: {
      empty: <EmptyState title={t("nodeDetail.noNetworkInterfaces")} />,
      // eslint-disable-next-line react-hooks/immutability -- Cloudscape calls this handler only after useCollection has returned its actions.
      noMatch: <NoMatchState onClearFilter={() => actions.setFiltering("")} />,
    },
    sorting: { defaultState: { sortingColumn: columns[0] } },
  });
  return (
    <Table
      {...collectionProps}
      variant="container"
      items={items}
      columnDefinitions={columns}
      trackBy="iface"
      resizableColumns
      enableKeyboardNavigation
      header={
        <Header variant="h2" counter={`(${interfaces.length})`} description={t("nodeDetail.networkList.description")} info={<InfoLink helpId="nodeDetail.network" />}>
          {t("nodeDetail.networkInterfaces")}
        </Header>
      }
      filter={
        <TextFilter
          {...filterProps}
          filteringPlaceholder={t("nodeDetail.networkList.findPlaceholder")}
          filteringAriaLabel={t("nodeDetail.networkList.findPlaceholder")}
          countText={formatMessage(t("nodes.list.matches"), { count: filteredItemsCount ?? 0 })}
        />
      }
    />
  );
}

function storageState(storage: PveStorage): string | undefined {
  if (storage.status) return storage.status;
  if (storage.enabled === 0) return "disabled";
  if (storage.active === 0) return "inactive";
  if (storage.active === 1) return "active";
  return undefined;
}

/** Storage tab: storages available on this node with their usage. */
export function StorageTab({ storages }: { storages: PveStorage[] }) {
  const { t } = useTranslation();
  const columns: TableProps.ColumnDefinition<PveStorage>[] = [
    { id: "storage", header: t("common.name"), cell: ({ storage }) => storage, isRowHeader: true, sortingField: "storage" },
    { id: "status", header: t("common.status"), cell: (item) => <ResourceStatus kind="storage" status={storageState(item)} /> },
    { id: "type", header: t("nodeDetail.type"), cell: ({ type }) => type, sortingField: "type" },
    { id: "content", header: t("nodeDetail.content"), cell: ({ content }) => valueOrDash(content?.split(",").join(", ")) },
    { id: "shared", header: t("nodeDetail.storageList.shared"), cell: ({ shared }) => (shared === undefined ? EMPTY_VALUE : t(shared ? "common.yes" : "common.no")) },
    {
      id: "usage",
      header: t("common.usage"),
      cell: ({ used, total }) => {
        const percent = usagePercent(used, total);
        return percent === undefined ? EMPTY_VALUE : <ProgressBar value={percent} additionalInfo={formatUsage(used, total, t)} ariaLabel={t("common.usage")} />;
      },
      sortingComparator: (a, b) => (usagePercent(a.used, a.total) ?? -1) - (usagePercent(b.used, b.total) ?? -1),
      minWidth: 200,
    },
    { id: "capacity", header: t("nodeDetail.capacity"), cell: ({ total }) => formatBytes(total), sortingComparator: (a, b) => (a.total ?? 0) - (b.total ?? 0) },
  ];
  const { items, collectionProps } = useCollection(storages, {
    sorting: { defaultState: { sortingColumn: columns[0] } },
  });
  return (
    <Table
      {...collectionProps}
      variant="container"
      items={items}
      columnDefinitions={columns}
      trackBy="storage"
      resizableColumns
      enableKeyboardNavigation
      empty={<EmptyState title={t("nodeDetail.noStorageAvailable")} description={t("nodeDetail.storageList.emptyDescription")} />}
      header={
        <Header variant="h2" counter={`(${storages.length})`} description={t("nodeDetail.storageList.description")} info={<InfoLink helpId="nodeDetail.storage" />}>
          {t("nodeDetail.storage")}
        </Header>
      }
    />
  );
}
