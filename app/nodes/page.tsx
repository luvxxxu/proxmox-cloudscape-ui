"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown, { type ButtonDropdownProps } from "@cloudscape-design/components/button-dropdown";
import CollectionPreferences from "@cloudscape-design/components/collection-preferences";
import Header from "@cloudscape-design/components/header";
import Pagination from "@cloudscape-design/components/pagination";
import ProgressBar from "@cloudscape-design/components/progress-bar";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import Link from "@/app/components/app-link";
import { EMPTY_VALUE, EmptyState, formatMessage, NoMatchState } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { ResourceStatus } from "@/app/components/resource-status";
import { requestResource, useResourceTaskRefresh } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { formatBytes, formatUptime, subscriptionLevelLabel, usagePercent } from "./_components/format";
import JoinClusterModal from "./_components/join-cluster-modal";
import NodePowerModal, { type NodePowerTarget } from "./_components/node-power-modal";
import { type TablePreferences, useStoredPreferences } from "./_components/use-stored-preferences";

interface PveNode {
  node: string;
  status: "online" | "offline" | "unknown";
  cpu?: number;
  maxcpu?: number;
  mem?: number;
  maxmem?: number;
  disk?: number;
  maxdisk?: number;
  uptime?: number;
  level?: string;
}

interface ClusterGuest {
  type?: string;
  node?: string;
}

interface GuestCounts { vms: number; containers: number }

const PREFERENCES_KEY = "pve-nodes-table-preferences";

const DEFAULT_PREFERENCES: TablePreferences = {
  pageSize: 20,
  wrapLines: false,
  stripedRows: false,
  contentDensity: "comfortable",
  contentDisplay: [
    { id: "node", visible: true },
    { id: "status", visible: true },
    { id: "cpu", visible: true },
    { id: "memory", visible: true },
    { id: "disk", visible: true },
    { id: "uptime", visible: true },
    { id: "vms", visible: true },
    { id: "containers", visible: true },
    { id: "subscription", visible: true },
  ],
};

const FORM_HEADERS = { "Content-Type": "application/x-www-form-urlencoded" };

export default function NodesPage() {
  const { t } = useTranslation();
  const { addSuccess, addError } = useNotifications();
  usePageHelp("nodes.list");
  const [nodes, setNodes] = useState<PveNode[]>([]);
  const [guestCounts, setGuestCounts] = useState<Record<string, GuestCounts> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preferences, setPreferences] = useStoredPreferences(PREFERENCES_KEY, DEFAULT_PREFERENCES);
  const [joinVisible, setJoinVisible] = useState(false);
  const [powerTarget, setPowerTarget] = useState<NodePowerTarget | null>(null);
  const [wolLoading, setWolLoading] = useState(false);

  const loadNodes = useCallback(async () => {
    try {
      setLoading(true);
      const [data, guests] = await Promise.all([
        requestResource<PveNode[]>("/api/proxmox/nodes"),
        // Guest counts are supplementary: the list still loads when the resource index is unavailable.
        requestResource<ClusterGuest[]>("/api/proxmox/cluster/resources?type=vm").catch(() => null),
      ]);
      setNodes(Array.isArray(data) ? data : []);
      if (Array.isArray(guests)) {
        const counts: Record<string, GuestCounts> = {};
        for (const guest of guests) {
          if (!guest.node) continue;
          const entry = counts[guest.node] ?? (counts[guest.node] = { vms: 0, containers: 0 });
          if (guest.type === "qemu") entry.vms += 1;
          if (guest.type === "lxc") entry.containers += 1;
        }
        setGuestCounts(counts);
      } else {
        setGuestCounts(null);
      }
      setError(null);
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : t("nodes.failedToLoad"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useResourceTaskRefresh(loadNodes);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Start the external API request and its loading indicator when this view mounts.
    void loadNodes();
  }, [loadNodes]);

  const columnDefinitions = useMemo<TableProps.ColumnDefinition<PveNode>[]>(() => [
    {
      id: "node",
      header: t("common.name"),
      cell: ({ node }) => <Link href={`/nodes/${encodeURIComponent(node)}`}>{node}</Link>,
      sortingField: "node",
      isRowHeader: true,
      minWidth: 140,
    },
    {
      id: "status",
      header: t("common.status"),
      cell: ({ status }) => <ResourceStatus kind="node" status={status} />,
      sortingField: "status",
      minWidth: 120,
    },
    {
      id: "cpu",
      header: t("nodes.list.cpuUsage"),
      cell: ({ cpu, maxcpu, status }) => status === "online" && cpu !== undefined && Number.isFinite(cpu) ? (
        <ProgressBar
          value={cpu * 100}
          additionalInfo={maxcpu ? formatMessage(t("nodes.list.cpuCount"), { count: maxcpu }) : undefined}
          ariaLabel={t("nodes.list.cpuUsage")}
        />
      ) : EMPTY_VALUE,
      sortingComparator: (a, b) => (a.cpu ?? -1) - (b.cpu ?? -1),
      minWidth: 180,
    },
    {
      id: "memory",
      header: t("nodes.list.memoryUsage"),
      cell: ({ mem, maxmem, status }) => {
        const percent = usagePercent(mem, maxmem);
        return status === "online" && percent !== undefined ? (
          <ProgressBar value={percent} additionalInfo={formatMessage(t("nodes.format.usedOfTotal"), { used: formatBytes(mem), total: formatBytes(maxmem) })} ariaLabel={t("nodes.list.memoryUsage")} />
        ) : EMPTY_VALUE;
      },
      sortingComparator: (a, b) => (usagePercent(a.mem, a.maxmem) ?? -1) - (usagePercent(b.mem, b.maxmem) ?? -1),
      minWidth: 200,
    },
    {
      id: "disk",
      header: t("nodes.list.rootDiskUsage"),
      cell: ({ disk, maxdisk, status }) => {
        const percent = usagePercent(disk, maxdisk);
        return status === "online" && percent !== undefined ? (
          <ProgressBar value={percent} additionalInfo={formatMessage(t("nodes.format.usedOfTotal"), { used: formatBytes(disk), total: formatBytes(maxdisk) })} ariaLabel={t("nodes.list.rootDiskUsage")} />
        ) : EMPTY_VALUE;
      },
      sortingComparator: (a, b) => (usagePercent(a.disk, a.maxdisk) ?? -1) - (usagePercent(b.disk, b.maxdisk) ?? -1),
      minWidth: 200,
    },
    {
      id: "uptime",
      header: t("common.uptime"),
      cell: ({ uptime, status }) => status === "online" ? formatUptime(uptime, t) : EMPTY_VALUE,
      sortingComparator: (a, b) => (a.uptime ?? 0) - (b.uptime ?? 0),
      minWidth: 110,
    },
    {
      id: "vms",
      header: t("nodes.list.vms"),
      cell: ({ node }) => guestCounts ? String(guestCounts[node]?.vms ?? 0) : EMPTY_VALUE,
      sortingComparator: (a, b) => (guestCounts?.[a.node]?.vms ?? 0) - (guestCounts?.[b.node]?.vms ?? 0),
      minWidth: 70,
    },
    {
      id: "containers",
      header: t("nodes.list.containers"),
      cell: ({ node }) => guestCounts ? String(guestCounts[node]?.containers ?? 0) : EMPTY_VALUE,
      sortingComparator: (a, b) => (guestCounts?.[a.node]?.containers ?? 0) - (guestCounts?.[b.node]?.containers ?? 0),
      minWidth: 70,
    },
    {
      id: "subscription",
      header: t("nodes.list.subscription"),
      cell: ({ level }) => subscriptionLevelLabel(level, t),
      sortingComparator: (a, b) => (a.level ?? "").localeCompare(b.level ?? ""),
      minWidth: 120,
    },
  ], [guestCounts, t]);

  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } = useCollection(nodes, {
    filtering: {
      filteringFunction: (item, filteringText) => {
        const query = filteringText.trim().toLowerCase();
        if (!query) return true;
        return [item.node, item.status, subscriptionLevelLabel(item.level, t)].some((value) => value.toLowerCase().includes(query));
      },
      empty: (
        <EmptyState
          title={t("nodes.noNodes")}
          description={t("nodes.noNodesAvailable")}
          action={<Button onClick={() => void loadNodes()}>{t("common.refresh")}</Button>}
        />
      ),
      // eslint-disable-next-line react-hooks/immutability -- Cloudscape calls this handler only after useCollection has returned its actions.
      noMatch: <NoMatchState onClearFilter={() => actions.setFiltering("")} />,
    },
    sorting: { defaultState: { sortingColumn: columnDefinitions[0] } },
    pagination: { pageSize: preferences.pageSize },
    selection: { keepSelection: true, trackBy: "node" },
  });

  const selectedItems = useMemo(() => {
    // Keep the selection in sync with refreshed node data (status can change while selected).
    const byName = new Map(nodes.map((item) => [item.node, item]));
    return (collectionProps.selectedItems ?? []).map((item) => byName.get(item.node)).filter((item): item is PveNode => !!item);
  }, [collectionProps.selectedItems, nodes]);
  const single = selectedItems.length === 1 ? selectedItems[0] : null;
  const singleOnline = single?.status === "online" ? single : null;
  const allOffline = selectedItems.length > 0 && selectedItems.every((item) => item.status === "offline");

  const runWakeOnLan = useCallback(async (targets: PveNode[]) => {
    if (targets.length === 0) return;
    setWolLoading(true);
    const results = await Promise.allSettled(targets.map((item) => requestResource(`/api/proxmox/nodes/${encodeURIComponent(item.node)}/wakeonlan`, {
      method: "POST",
      headers: FORM_HEADERS,
      body: new URLSearchParams().toString(),
    })));
    results.forEach((result, index) => {
      const target = targets[index].node;
      if (result.status === "fulfilled") addSuccess(formatMessage(t("nodes.wolSuccess"), { node: target }));
      else addError(`${target}: ${result.reason instanceof Error ? result.reason.message : t("nodes.wolFailed")}`);
    });
    setWolLoading(false);
    await loadNodes();
  }, [addError, addSuccess, loadNodes, t]);

  const actionItems: ButtonDropdownProps.Items = [
    {
      id: "shell",
      text: t("nodes.list.openShell"),
      href: singleOnline ? `/nodes/${encodeURIComponent(singleOnline.node)}/shell` : undefined,
      external: true,
      externalIconAriaLabel: t("common.opensInNewTab"),
      disabled: !singleOnline,
      disabledReason: t("nodes.list.selectOneOnline"),
    },
    {
      id: "power",
      text: t("nodes.list.nodeState"),
      items: [
        { id: "reboot", text: t("nodes.power.reboot"), disabled: !singleOnline, disabledReason: t("nodes.list.selectOneOnline") },
        { id: "shutdown", text: t("nodes.power.shutdown"), disabled: !singleOnline, disabledReason: t("nodes.list.selectOneOnline") },
        { id: "wol", text: t("nodes.wakeOnLan"), disabled: !allOffline || wolLoading, disabledReason: t("nodes.list.selectOffline") },
      ],
    },
  ];

  const onAction = (id: string) => {
    if ((id === "reboot" || id === "shutdown") && singleOnline) setPowerTarget({ action: id, node: singleOnline.node });
    if (id === "wol" && allOffline) void runWakeOnLan(selectedItems);
  };

  const total = nodes.length;
  const counter = selectedItems.length > 0 ? `(${selectedItems.length}/${total})` : `(${total})`;

  return (
    <SpaceBetween size="m">
      {error ? (
        <Alert
          type="error"
          header={t("nodes.failedToLoad")}
          action={<Button onClick={() => void loadNodes()}>{t("common.retry")}</Button>}
        >
          {error}
        </Alert>
      ) : null}
      <Table
        {...collectionProps}
        selectedItems={selectedItems}
        items={items}
        selectionType="multi"
        columnDefinitions={columnDefinitions}
        columnDisplay={preferences.contentDisplay}
        variant="full-page"
        stickyHeader
        resizableColumns
        enableKeyboardNavigation
        trackBy="node"
        loading={loading && nodes.length === 0}
        loadingText={t("nodes.loading")}
        wrapLines={preferences.wrapLines}
        stripedRows={preferences.stripedRows}
        contentDensity={preferences.contentDensity}
        ariaLabels={{
          selectionGroupLabel: t("nodes.list.selectionGroup"),
          allItemsSelectionLabel: () => t("nodes.list.selectAll"),
          itemSelectionLabel: (_selection, item) => item.node,
          tableLabel: t("nodes.nodes"),
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={counter}
            description={t("nodes.list.description")}
            info={<InfoLink helpId="nodes.list" />}
            actions={
              <SpaceBetween size="xs" direction="horizontal">
                <Button iconName="refresh" ariaLabel={t("nodes.list.refresh")} loading={loading && nodes.length > 0} onClick={() => void loadNodes()} />
                <ButtonDropdown
                  items={actionItems}
                  disabled={selectedItems.length === 0}
                  loading={wolLoading}
                  onItemClick={({ detail }) => onAction(detail.id)}
                >
                  {t("common.actions")}
                </ButtonDropdown>
                <Button variant="primary" onClick={() => setJoinVisible(true)}>{t("nodes.joinCluster")}</Button>
              </SpaceBetween>
            }
          >
            {t("nodes.nodes")}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={t("nodes.findPlaceholder")}
            filteringAriaLabel={t("nodes.findPlaceholder")}
            countText={formatMessage(t("nodes.list.matches"), { count: filteredItemsCount ?? 0 })}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <CollectionPreferences
            title={t("common.preferences")}
            confirmLabel={t("common.confirm")}
            cancelLabel={t("common.cancel")}
            preferences={preferences}
            onConfirm={({ detail }) => setPreferences({
              pageSize: detail.pageSize ?? preferences.pageSize,
              wrapLines: detail.wrapLines ?? preferences.wrapLines,
              stripedRows: detail.stripedRows ?? preferences.stripedRows,
              contentDensity: detail.contentDensity ?? preferences.contentDensity,
              contentDisplay: detail.contentDisplay ?? preferences.contentDisplay,
            })}
            pageSizePreference={{
              title: t("common.pageSize"),
              options: [10, 20, 50].map((value) => ({ value, label: formatMessage(t("nodes.list.pageSizeOption"), { count: value }) })),
            }}
            wrapLinesPreference={{ label: t("common.wrapLines"), description: t("nodes.list.wrapLinesDescription") }}
            stripedRowsPreference={{ label: t("common.stripedRows"), description: t("nodes.list.stripedRowsDescription") }}
            contentDensityPreference={{ label: t("nodes.list.compactMode"), description: t("nodes.list.compactModeDescription") }}
            contentDisplayPreference={{
              title: t("common.columnPreferences"),
              options: [
                { id: "node", label: t("common.name"), alwaysVisible: true },
                { id: "status", label: t("common.status") },
                { id: "cpu", label: t("nodes.list.cpuUsage") },
                { id: "memory", label: t("nodes.list.memoryUsage") },
                { id: "disk", label: t("nodes.list.rootDiskUsage") },
                { id: "uptime", label: t("common.uptime") },
                { id: "vms", label: t("nodes.list.vms") },
                { id: "containers", label: t("nodes.list.containers") },
                { id: "subscription", label: t("nodes.list.subscription") },
              ],
            }}
          />
        }
      />
      {joinVisible && <JoinClusterModal onDismiss={() => setJoinVisible(false)} onJoined={loadNodes} />}
      <NodePowerModal
        key={powerTarget ? `${powerTarget.action}-${powerTarget.node}` : "none"}
        target={powerTarget}
        onDismiss={() => setPowerTarget(null)}
        onDone={loadNodes}
      />
    </SpaceBetween>
  );
}
