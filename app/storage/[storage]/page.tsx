"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs, { type KeyValuePairsProps } from "@cloudscape-design/components/key-value-pairs";
import Pagination from "@cloudscape-design/components/pagination";
import ProgressBar from "@cloudscape-design/components/progress-bar";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { EMPTY_VALUE, EmptyState, NoMatchState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import { InfoLink, usePageBreadcrumbs, usePageHelp } from "@/app/components/page-meta";
import { ResourceStatus } from "@/app/components/resource-status";
import { collectResourceResults, formatResourceBytes as formatBytes, isStorageActive } from "@/app/lib/resource-api";
import { requestResource, useResourceTaskRefresh } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { formatTimestamp, matchCountText } from "../_components/collection-utils";
import { useStorageActions } from "../_components/storage-actions";
import { StorageStatus } from "../_components/storage-status";
import { contentLabel, contentList, loadNodeStorage, nodeUsage, storageTypeLabel, summarizeStorage, usagePercent, type NodeStorage } from "../_components/storage-data";

interface StorageConfig {
  nodes?: string;
  path?: string;
  server?: string;
  export?: string;
  share?: string;
  vgname?: string;
  thinpool?: string;
  pool?: string;
  datastore?: string;
}

interface ContentItem {
  id: string;
  node: string;
  volid: string;
  name: string;
  content: string;
  format?: string;
  size?: number;
  ctime?: number;
  vmid?: number;
}

function decodeParam(value: string | undefined) {
  if (!value) return "";
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function UsageBar({ used, total, fraction, label }: { used?: number; total?: number; fraction?: number; label: string }) {
  const { t } = useTranslation();
  if (fraction === undefined) return <>{EMPTY_VALUE}</>;
  return (
    <ProgressBar
      value={usagePercent(fraction)}
      additionalInfo={formatMessage(t("storage.usageOf"), { used: formatBytes(used), total: formatBytes(total) })}
      ariaLabel={label}
    />
  );
}

export default function StorageDetailsPage() {
  const params = useParams<{ storage: string }>();
  const storageId = decodeParam(params.storage);
  const router = useRouter();
  const { t } = useTranslation();
  usePageHelp("storage.detail");
  usePageBreadcrumbs(storageId ? [
    { text: "Proxmox VE", href: "/" },
    { text: t("nav.storage"), href: "/storage" },
    { text: storageId, href: `/storage/${encodeURIComponent(storageId)}` },
  ] : null);

  const [entries, setEntries] = useState<NodeStorage[]>([]);
  const [nodeNames, setNodeNames] = useState<string[]>([]);
  const [config, setConfig] = useState<StorageConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [contentItems, setContentItems] = useState<ContentItem[]>([]);
  const [contentLoading, setContentLoading] = useState(true);
  const [contentError, setContentError] = useState<string | null>(null);

  const summary = useMemo(() => summarizeStorage(entries)[0] ?? null, [entries]);

  const loadContent = useCallback(async (nodes: NodeStorage[]) => {
    const active = nodes.filter((entry) => isStorageActive(entry));
    // Shared storage has the same content on every node, so one node is enough.
    const sources = active.some((entry) => entry.shared === 1) ? active.slice(0, 1) : active;
    try {
      setContentLoading(true);
      const lists = await Promise.allSettled(sources.map(async ({ node }) => {
        const items = await requestResource<Omit<ContentItem, "id" | "node" | "name">[]>(`/api/proxmox/nodes/${node}/storage/${encodeURIComponent(storageId)}/content`);
        return (items ?? []).map((item) => ({
          ...item,
          id: `${node}:${item.volid}`,
          node,
          name: item.volid.includes(":") ? item.volid.slice(item.volid.indexOf(":") + 1) : item.volid,
        }));
      }));
      const result = collectResourceResults(lists, sources.map((entry) => entry.node));
      setContentItems(result.values);
      setContentError(result.errors.length ? result.errors.join("; ") : null);
    } finally {
      setContentLoading(false);
    }
  }, [storageId]);

  const load = useCallback(async () => {
    if (!storageId) return;
    try {
      setLoading(true);
      const [storageResult, configResult] = await Promise.allSettled([
        loadNodeStorage(),
        requestResource<StorageConfig>(`/api/proxmox/storage/${encodeURIComponent(storageId)}`),
      ]);
      if (storageResult.status === "rejected") throw storageResult.reason;
      const matching = storageResult.value.entries.filter((entry) => entry.storage === storageId);
      setEntries(matching);
      setNodeNames(storageResult.value.nodes.map((node) => node.node));
      setConfig(configResult.status === "fulfilled" ? configResult.value : null);
      setError(storageResult.value.errors.length ? storageResult.value.errors.join("; ") : null);
      void loadContent(matching);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t("storage.failedToLoad"));
      setContentLoading(false);
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, [loadContent, storageId, t]);

  useResourceTaskRefresh(load);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Start the external API request and its loading indicator when this view mounts.
    void load();
  }, [load]);

  const { openEdit, openDelete, loadingEdit, modals } = useStorageActions({
    nodeNames,
    onChanged: load,
    onDeleted: () => router.push("/storage"),
  });

  const nodeColumns = useMemo<TableProps.ColumnDefinition<NodeStorage>[]>(() => [
    { id: "node", header: t("storage.node"), cell: (entry) => entry.node, sortingField: "node", isRowHeader: true },
    {
      id: "status",
      header: t("common.status"),
      cell: (entry) => <ResourceStatus kind="storage" status={entry.enabled === 0 ? "disabled" : isStorageActive(entry) ? "available" : "unavailable"} />,
    },
    {
      id: "usage",
      header: t("common.usage"),
      cell: (entry) => {
        const usage = nodeUsage(entry);
        return <UsageBar used={usage.used} total={usage.total} fraction={isStorageActive(entry) ? usage.fraction : undefined} label={formatMessage(t("storage.usageAriaLabel"), { name: entry.node })} />;
      },
      minWidth: 220,
    },
    { id: "used", header: t("storage.used"), cell: (entry) => formatBytes(entry.used) },
    { id: "avail", header: t("storage.available"), cell: (entry) => formatBytes(entry.avail) },
    { id: "total", header: t("storage.total"), cell: (entry) => formatBytes(entry.total) },
  ], [t]);

  const showContentNode = summary ? !summary.shared && summary.nodes.length > 1 : false;
  const contentColumns = useMemo<TableProps.ColumnDefinition<ContentItem>[]>(() => [
    { id: "name", header: t("common.name"), cell: (item) => item.name, sortingField: "name", isRowHeader: true, width: 290, minWidth: 200 },
    {
      id: "content",
      header: t("storage.contentType"),
      cell: (item) => contentLabel(item.content, t),
      sortingComparator: (a, b) => contentLabel(a.content, t).localeCompare(contentLabel(b.content, t)),
      width: 160, minWidth: 120,
    },
    { id: "node", header: t("storage.node"), cell: (item) => item.node, sortingField: "node", width: 100, minWidth: 80 },
    { id: "format", header: t("storage.details.format"), cell: (item) => valueOrDash(item.format), sortingField: "format", width: 110, minWidth: 90 },
    { id: "size", header: t("storage.details.size"), cell: (item) => formatBytes(item.size), sortingComparator: (a, b) => (a.size ?? 0) - (b.size ?? 0), width: 100, minWidth: 90 },
    { id: "vmid", header: t("storage.details.guestId"), cell: (item) => valueOrDash(item.vmid), sortingComparator: (a, b) => (a.vmid ?? 0) - (b.vmid ?? 0), width: 120, minWidth: 100 },
    { id: "ctime", header: t("storage.details.created"), cell: (item) => formatTimestamp(item.ctime), sortingComparator: (a, b) => (a.ctime ?? 0) - (b.ctime ?? 0), width: 190, minWidth: 170 },
  ], [t]);

  const content = useCollection(contentItems, {
    filtering: {
      filteringFunction: (item, text) => {
        const query = text.trim().toLowerCase();
        if (!query) return true;
        return [item.volid, item.node, item.content, contentLabel(item.content, t), item.format ?? "", String(item.vmid ?? "")].some((value) => value.toLowerCase().includes(query));
      },
      empty: <EmptyState title={t("storage.details.noContent")} description={t("storage.details.noContentDescription")} />,
      // eslint-disable-next-line react-hooks/immutability -- Cloudscape calls this event handler only after useCollection has returned its actions.
      noMatch: <NoMatchState onClearFilter={() => content.actions.setFiltering("")} />,
    },
    sorting: { defaultState: { sortingColumn: contentColumns[0] } },
    pagination: { pageSize: 10 },
  });

  if (!loaded && loading) {
    return <Spinner size="large" />;
  }

  if (!summary) {
    return (
      <SpaceBetween size="l">
        <Header variant="h1">{storageId}</Header>
        <Alert
          type="error"
          header={error ? t("storage.failedToLoad") : t("storage.details.notFound")}
          action={<Button onClick={() => void load()}>{t("common.retry")}</Button>}
        >
          {error ?? formatMessage(t("storage.details.notFoundDescription"), { name: storageId })}
        </Alert>
      </SpaceBetween>
    );
  }

  const canUpload = summary.content.includes("iso") || summary.content.includes("vztmpl");
  const configuredNodes = (config?.nodes ?? "").split(",").map((node) => node.trim()).filter(Boolean);
  const detailItems: KeyValuePairsProps.Item[] = [
    { label: t("storage.type"), value: storageTypeLabel(summary.type, t) },
    { label: t("common.status"), value: <StorageStatus summary={summary} /> },
    { label: t("storage.columns.shared"), value: summary.shared ? t("common.yes") : t("common.no") },
    { label: t("storage.form.enabled"), value: summary.enabled ? t("common.yes") : t("common.no") },
    { label: t("storage.content"), value: contentList(summary.content, t) || EMPTY_VALUE },
    { label: t("storage.nodes"), value: configuredNodes.length ? configuredNodes.join(", ") : t("storage.form.allNodes") },
    {
      label: t("common.usage"),
      value: <UsageBar used={summary.used} total={summary.total} fraction={summary.fraction} label={formatMessage(t("storage.usageAriaLabel"), { name: summary.storage })} />,
    },
  ];
  const optionalDetails: [keyof StorageConfig, string][] = [
    ["path", "storage.path"],
    ["server", "storage.server"],
    ["export", "storage.export_"],
    ["share", "storage.share"],
    ["vgname", "storage.volumeGroup"],
    ["thinpool", "storage.thinPool"],
    ["pool", "storage.pool"],
    ["datastore", "storage.details.datastore"],
  ];
  for (const [key, labelKey] of optionalDetails) {
    if (config?.[key]) detailItems.push({ label: t(labelKey), value: config[key] });
  }

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={storageTypeLabel(summary.type, t)}
        info={<InfoLink helpId="storage.detail" />}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" ariaLabel={t("storage.refreshAriaLabel")} loading={loading} onClick={() => void load()} />
            {canUpload ? <Button onClick={() => router.push("/storage/upload")}>{t("nav.uploadIsoTemplate")}</Button> : null}
            <Button loading={loadingEdit !== null} onClick={() => void openEdit({ storage: summary.storage, type: summary.type, content: summary.content.join(",") })}>{t("common.edit")}</Button>
            <Button onClick={() => openDelete(summary.storage)}>{t("common.delete")}</Button>
          </SpaceBetween>
        }
      >
        {summary.storage}
      </Header>

      {error ? (
        <Alert type="error" header={t("storage.failedToLoad")} action={<Button onClick={() => void load()}>{t("common.retry")}</Button>}>
          {error}
        </Alert>
      ) : null}

      <Container header={<Header variant="h2">{t("storage.details.title")}</Header>}>
        <KeyValuePairs columns={4} items={detailItems} />
      </Container>

      <Table
        variant="container"
        items={summary.nodes}
        columnDefinitions={nodeColumns}
        trackBy="node"
        header={<Header variant="h2" counter={`(${summary.nodes.length})`} description={t("storage.details.nodesDescription")}>{t("storage.nodes")}</Header>}
        empty={<EmptyState title={t("storage.details.noNodes")} />}
      />

      <Table
        {...content.collectionProps}
        variant="container"
        items={content.items}
        columnDefinitions={contentColumns}
        resizableColumns
        columnDisplay={contentColumns.map((column) => ({ id: column.id ?? "", visible: column.id !== "node" || showContentNode }))}
        trackBy="id"
        loading={contentLoading}
        loadingText={t("storage.details.loadingContent")}
        header={
          <Header variant="h2" counter={`(${contentItems.length})`} description={t("storage.details.contentDescription")}>
            {t("storage.content")}
          </Header>
        }
        filter={
          <SpaceBetween size="xs">
            {contentError ? <Alert type="warning">{contentError}</Alert> : null}
            <TextFilter
              {...content.filterProps}
              filteringPlaceholder={t("storage.details.findContent")}
              filteringAriaLabel={t("storage.details.findContent")}
              countText={matchCountText(t, "storage", content.filteredItemsCount ?? 0)}
            />
          </SpaceBetween>
        }
        pagination={<Pagination {...content.paginationProps} />}
      />
      {modals}
    </SpaceBetween>
  );
}
