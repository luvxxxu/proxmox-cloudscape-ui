"use client";

import type { ReactNode } from "react";
import BarChart from "@cloudscape-design/components/bar-chart";
import Box from "@cloudscape-design/components/box";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import LineChart from "@cloudscape-design/components/line-chart";
import ProgressBar from "@cloudscape-design/components/progress-bar";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import Alert from "@cloudscape-design/components/alert";
import { spaceScaledXl } from "@cloudscape-design/design-tokens";
import Link from "@/app/components/app-link";
import { EmptyState, formatMessage } from "@/app/components/collection-states";
import { ResourceStatus } from "@/app/components/resource-status";
import { useSettings } from "@/app/components/settings-context";
import { useTranslation } from "@/app/lib/use-translation";
import { clusterCpuPercent, type PveNode, type PveResource, type PveRrdPoint, type RrdTimeframe } from "@/app/lib/dashboard-data";
import { formatBytes, formatChartTime, formatRate, formatTimestamp, percent } from "./format";
import { nodeCpuPercent, nodeMemoryPercent, type GuestSummary, type StorageSummary } from "./derive";
import type { RecentTask } from "./use-recent-tasks";
import { taskDescription } from "@/app/lib/task-label";

type T = (key: string) => string;

const PVE_DOCS_URL = "https://pve.proxmox.com/pve-docs/";
const PVE_API_URL = "https://pve.proxmox.com/pve-docs/api-viewer/index.html";
const PVE_FORUM_URL = "https://forum.proxmox.com/";

/** Most dashboard lists show a handful of rows: the item is an overview, and "View all" opens the full list. */
export const ITEM_ROWS = 5;

function chartStrings(t: T, kind: "bar" | "line") {
  return {
    detailPopoverDismissAriaLabel: t("dashboard.chart.dismiss"),
    legendAriaLabel: t("dashboard.chart.legend"),
    chartAriaRoleDescription: t(kind === "bar" ? "dashboard.chart.barChart" : "dashboard.chart.lineChart"),
    xAxisAriaRoleDescription: t("dashboard.chart.xAxis"),
    yAxisAriaRoleDescription: t("dashboard.chart.yAxis"),
  };
}

/** Centered "View all" footer links (layout-only styles). */
function ViewAll({ links }: { links: { href: string; text: string }[] }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: spaceScaledXl }}>
      {links.map((link) => <Link key={link.href} href={link.href}>{link.text}</Link>)}
    </div>
  );
}

/* ---------------------------------------------------------------- Overview */

function Counter({ value, href, ariaLabel, caption }: { value: string; href: string; ariaLabel: string; caption: ReactNode }) {
  return (
    <SpaceBetween size="xs">
      <Link variant="awsui-value-large" href={href} ariaLabel={ariaLabel}>{value}</Link>
      <Box variant="small" color="text-body-secondary">{caption}</Box>
    </SpaceBetween>
  );
}

export function OverviewItem({ nodes, vms, containers, storages }: { nodes: PveNode[]; vms: PveResource[]; containers: PveResource[]; storages: StorageSummary[] }) {
  const { t } = useTranslation();
  const runningVms = vms.filter((vm) => vm.status === "running").length;
  const runningCts = containers.filter((ct) => ct.status === "running").length;
  const onlineNodes = nodes.filter((node) => node.status === "online").length;
  const offlineNodes = nodes.length - onlineNodes;
  const storageUsed = storages.reduce((sum, storage) => sum + storage.used, 0);
  const storageTotal = storages.reduce((sum, storage) => sum + storage.total, 0);
  const storagePercent = percent(storageUsed, storageTotal);

  return (
    <Container header={<Header variant="h2" description={t("dashboard.overviewDescription")}>{t("dashboard.overviewTitle")}</Header>}>
      <KeyValuePairs
        columns={4}
        items={[
          {
            label: t("dashboard.virtualMachines"),
            value: <Counter value={`${runningVms} / ${vms.length}`} href="/vms" caption={t("dashboard.runningOfTotal")} ariaLabel={formatMessage(t("dashboard.vmCountAriaLabel"), { running: runningVms, total: vms.length })} />,
          },
          {
            label: t("dashboard.containers"),
            value: <Counter value={`${runningCts} / ${containers.length}`} href="/containers" caption={t("dashboard.runningOfTotal")} ariaLabel={formatMessage(t("dashboard.containerCountAriaLabel"), { running: runningCts, total: containers.length })} />,
          },
          {
            label: t("dashboard.nodes"),
            value: (
              <Counter
                value={`${onlineNodes} / ${nodes.length}`}
                href="/nodes"
                ariaLabel={formatMessage(t("dashboard.nodeCountAriaLabel"), { online: onlineNodes, total: nodes.length })}
                caption={offlineNodes > 0
                  ? <StatusIndicator type="warning">{formatMessage(t("dashboard.nodesOffline"), { count: offlineNodes })}</StatusIndicator>
                  : t("dashboard.onlineOfTotal")}
              />
            ),
          },
          {
            label: t("dashboard.storage"),
            value: (
              <Counter
                value={`${storagePercent}%`}
                href="/storage"
                ariaLabel={formatMessage(t("dashboard.storageAriaLabel"), { percent: storagePercent })}
                caption={formatMessage(t("dashboard.usedOfTotal"), { used: formatBytes(storageUsed), total: formatBytes(storageTotal) })}
              />
            ),
          },
        ]}
      />
    </Container>
  );
}

/* -------------------------------------------------------- Node utilization */

const NODE_CHART_LIMIT = 8;

export function NodeUtilizationItem({ nodes }: { nodes: PveNode[] }) {
  const { t } = useTranslation();
  const online = nodes.filter((node) => node.status === "online").sort((a, b) => a.node.localeCompare(b.node, undefined, { numeric: true })).slice(0, NODE_CHART_LIMIT);
  const totalMem = nodes.reduce((sum, node) => sum + node.maxmem, 0);
  const usedMem = nodes.reduce((sum, node) => sum + node.mem, 0);
  const formatValue = (value: number) => `${value.toFixed(1)}%`;

  return (
    <Container
      fitHeight
      header={
        <Header variant="h2" description={formatMessage(t("dashboard.nodeUtilizationDescription"), { cpu: clusterCpuPercent(nodes), memory: percent(usedMem, totalMem) })}>
          {t("dashboard.nodeUtilizationTitle")}
        </Header>
      }
      footer={<ViewAll links={[{ href: "/nodes", text: t("dashboard.viewAllNodes") }]} />}
    >
      <BarChart
        series={[
          { title: t("dashboard.cpu"), type: "bar", data: online.map((node) => ({ x: node.node, y: nodeCpuPercent(node) })), valueFormatter: formatValue },
          { title: t("dashboard.memory"), type: "bar", data: online.map((node) => ({ x: node.node, y: nodeMemoryPercent(node) })), valueFormatter: formatValue },
        ]}
        xDomain={online.map((node) => node.node)}
        yDomain={[0, 100]}
        xScaleType="categorical"
        yTickFormatter={(value) => `${value}%`}
        height={250}
        hideFilter
        ariaLabel={t("dashboard.nodeUtilizationAriaLabel")}
        i18nStrings={chartStrings(t, "bar")}
        empty={<EmptyState title={t("dashboard.noOnlineNodes")} description={t("dashboard.noOnlineNodesDescription")} />}
        noMatch={<EmptyState title={t("dashboard.noMatchingData")} description={t("dashboard.noMatchingDataDescription")} />}
      />
    </Container>
  );
}

/* ----------------------------------------------------------- Storage usage */

export function StorageUsageItem({ storages }: { storages: StorageSummary[] }) {
  const { t } = useTranslation();
  const items = [...storages].sort((a, b) => b.usage - a.usage || a.name.localeCompare(b.name)).slice(0, ITEM_ROWS);
  return (
    <Container
      fitHeight
      header={<Header variant="h2" counter={`(${storages.length})`} description={t("dashboard.storageUsageDescription")}>{t("dashboard.storageUsageTitle")}</Header>}
      footer={<ViewAll links={[{ href: "/storage", text: t("dashboard.viewAllStorage") }]} />}
    >
      <Table
        variant="borderless"
        items={items}
        trackBy="key"
        ariaLabels={{ tableLabel: t("dashboard.storageUsageTitle") }}
        columnDefinitions={[
          { id: "name", header: t("dashboard.storageColumn"), cell: (item) => item.name, isRowHeader: true },
          { id: "node", header: t("dashboard.nodeColumn"), cell: (item) => (item.shared ? t("dashboard.shared") : item.node) },
          {
            id: "usage",
            header: t("dashboard.usageColumn"),
            minWidth: 200,
            cell: (item) => (
              <ProgressBar
                value={item.usage}
                ariaLabel={`${item.name} ${t("dashboard.usageColumn")}`}
                additionalInfo={formatMessage(t("dashboard.usedOfTotalShort"), { used: formatBytes(item.used), total: formatBytes(item.total) })}
              />
            ),
          },
        ]}
        empty={<EmptyState title={t("dashboard.noStorage")} description={t("dashboard.noStorageDescription")} />}
      />
    </Container>
  );
}

/* ----------------------------------------------------- Utilization history */

export function UtilizationHistoryItem({
  rrd,
  timeframe,
  onTimeframeChange,
  loading,
  unavailableNodes,
}: {
  rrd: PveRrdPoint[];
  timeframe: RrdTimeframe;
  onTimeframeChange: (timeframe: RrdTimeframe) => void;
  loading: boolean;
  unavailableNodes: string[];
}) {
  const { t } = useTranslation();
  const cpuData = rrd.filter((point) => Number.isFinite(point.cpu)).map((point) => ({ x: new Date(point.time * 1000), y: Math.round((point.cpu ?? 0) * 1000) / 10 }));
  const memData = rrd
    .filter((point) => Number.isFinite(point.memused) && Number.isFinite(point.memtotal) && Number(point.memtotal) > 0)
    .map((point) => ({ x: new Date(point.time * 1000), y: Math.round(((point.memused ?? 0) / Number(point.memtotal)) * 1000) / 10 }));
  const inData = rrd.filter((point) => Number.isFinite(point.netin)).map((point) => ({ x: new Date(point.time * 1000), y: point.netin ?? 0 }));
  const outData = rrd.filter((point) => Number.isFinite(point.netout)).map((point) => ({ x: new Date(point.time * 1000), y: point.netout ?? 0 }));
  const times = rrd.map((point) => new Date(point.time * 1000));
  const xDomain = times.length >= 2 ? [times[0], times[times.length - 1]] : undefined;
  const statusType = loading && rrd.length === 0 ? "loading" : "finished";
  const tick = (value: Date) => formatChartTime(value, timeframe);
  const percentValue = (value: number) => `${value.toFixed(1)}%`;
  const empty = <EmptyState title={t("dashboard.noHistory")} description={t("dashboard.noHistoryDescription")} />;
  const noMatch = <EmptyState title={t("dashboard.noMatchingData")} description={t("dashboard.noMatchingDataDescription")} />;
  const options: { id: RrdTimeframe; text: string }[] = [
    { id: "hour", text: t("dashboard.timeRangeHour") },
    { id: "day", text: t("dashboard.timeRangeDay") },
    { id: "week", text: t("dashboard.timeRangeWeek") },
    { id: "month", text: t("dashboard.timeRangeMonth") },
    { id: "year", text: t("dashboard.timeRangeYear") },
  ];

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={t("dashboard.historyDescription")}
          actions={
            <SegmentedControl
              label={t("dashboard.timeRange")}
              selectedId={timeframe}
              options={options}
              onChange={({ detail }) => onTimeframeChange(detail.selectedId as RrdTimeframe)}
            />
          }
        >
          {t("dashboard.historyTitle")}
        </Header>
      }
    >
      <SpaceBetween size="m">
        {unavailableNodes.length > 0 && (
          <Alert type="info">{formatMessage(t("dashboard.historyUnavailable"), { nodes: unavailableNodes.join(", ") })}</Alert>
        )}
        <ColumnLayout columns={2}>
          <SpaceBetween size="xs">
            <Box variant="h3">{t("dashboard.cpuMemoryHistory")}</Box>
            <LineChart
              series={[
                { title: t("dashboard.cpu"), type: "line", data: cpuData, valueFormatter: percentValue },
                { title: t("dashboard.memory"), type: "line", data: memData, valueFormatter: percentValue },
              ]}
              xDomain={xDomain}
              yDomain={[0, 100]}
              xScaleType="time"
              xTickFormatter={tick}
              yTickFormatter={(value) => `${value}%`}
              height={200}
              hideFilter
              statusType={statusType}
              loadingText={t("dashboard.loadingHistory")}
              ariaLabel={t("dashboard.cpuMemoryHistoryAriaLabel")}
              i18nStrings={chartStrings(t, "line")}
              empty={empty}
              noMatch={noMatch}
            />
          </SpaceBetween>
          <SpaceBetween size="xs">
            <Box variant="h3">{t("dashboard.networkHistory")}</Box>
            <LineChart
              series={[
                { title: t("dashboard.inbound"), type: "line", data: inData, valueFormatter: formatRate },
                { title: t("dashboard.outbound"), type: "line", data: outData, valueFormatter: formatRate },
              ]}
              xDomain={xDomain}
              xScaleType="time"
              xTickFormatter={tick}
              yTickFormatter={formatRate}
              height={200}
              hideFilter
              statusType={statusType}
              loadingText={t("dashboard.loadingHistory")}
              ariaLabel={t("dashboard.networkHistoryAriaLabel")}
              i18nStrings={chartStrings(t, "line")}
              empty={empty}
              noMatch={noMatch}
            />
          </SpaceBetween>
        </ColumnLayout>
      </SpaceBetween>
    </Container>
  );
}

/* -------------------------------------------------------------- Top guests */

export function TopGuestsItem({ guests }: { guests: GuestSummary[] }) {
  const { t } = useTranslation();
  return (
    <Container
      fitHeight
      header={<Header variant="h2" description={t("dashboard.topGuestsDescription")}>{t("dashboard.topGuestsTitle")}</Header>}
      footer={<ViewAll links={[{ href: "/vms", text: t("dashboard.viewAllVms") }, { href: "/containers", text: t("dashboard.viewAllContainers") }]} />}
    >
      <Table
        variant="borderless"
        items={guests}
        trackBy="key"
        ariaLabels={{ tableLabel: t("dashboard.topGuestsTitle") }}
        columnDefinitions={[
          {
            id: "name",
            header: t("dashboard.nameColumn"),
            isRowHeader: true,
            cell: (guest) => guest.vmid === undefined
              ? guest.name
              : <Link href={`/${guest.kind === "qemu" ? "vms" : "containers"}/${guest.vmid}`}>{guest.name}</Link>,
          },
          { id: "type", header: t("dashboard.typeColumn"), cell: (guest) => (guest.kind === "qemu" ? t("dashboard.typeVm") : t("dashboard.typeContainer")) },
          { id: "node", header: t("dashboard.nodeColumn"), cell: (guest) => guest.node },
          { id: "cpu", header: t("dashboard.cpuColumn"), cell: (guest) => `${guest.cpu.toFixed(1)}%` },
          { id: "memory", header: t("dashboard.memoryColumn"), cell: (guest) => `${guest.memory}%` },
        ]}
        empty={<EmptyState title={t("dashboard.noRunningGuests")} description={t("dashboard.noRunningGuestsDescription")} />}
      />
    </Container>
  );
}

/* ------------------------------------------------------------ Recent tasks */

function taskLabel(t: T, task: RecentTask) {
  return taskDescription(t, task.type, task.id);
}

export function RecentTasksItem({ tasks, loading, error, loadedAt }: { tasks: RecentTask[]; loading: boolean; error: string | null; loadedAt: number }) {
  const { t, language } = useTranslation();
  const { dateFormat } = useSettings();
  return (
    <Container
      fitHeight
      header={<Header variant="h2" description={t("dashboard.recentTasksDescription")}>{t("dashboard.recentTasksTitle")}</Header>}
      footer={<ViewAll links={[{ href: "/logs/tasks", text: t("dashboard.viewAllTasks") }]} />}
    >
      {error && tasks.length === 0 ? (
        <Box textAlign="center" padding={{ vertical: "l" }}>
          <StatusIndicator type="error">{t("dashboard.tasksError")}</StatusIndicator>
        </Box>
      ) : (
        <Table
          variant="borderless"
          items={tasks}
          trackBy="upid"
          loading={loading && tasks.length === 0}
          loadingText={t("dashboard.loadingTasks")}
          ariaLabels={{ tableLabel: t("dashboard.recentTasksTitle") }}
          columnDefinitions={[
            { id: "task", header: t("dashboard.taskColumn"), cell: (task) => taskLabel(t, task), isRowHeader: true },
            { id: "status", header: t("dashboard.statusColumn"), cell: (task) => <ResourceStatus kind="task" status={task.status} /> },
            { id: "started", header: t("dashboard.startedColumn"), minWidth: 150, cell: (task) => formatTimestamp(task.starttime, loadedAt, dateFormat, language) },
          ]}
          empty={<EmptyState title={t("dashboard.noTasks")} description={t("dashboard.noTasksDescription")} />}
        />
      )}
    </Container>
  );
}

/* --------------------------------------------------- Additional resources */

export function AdditionalResourcesItem() {
  const { t } = useTranslation();
  const external = [
    { href: PVE_DOCS_URL, text: t("dashboard.docsLink"), description: t("dashboard.docsDescription") },
    { href: PVE_API_URL, text: t("dashboard.apiReferenceLink"), description: t("dashboard.apiReferenceDescription") },
    { href: PVE_FORUM_URL, text: t("dashboard.forumLink"), description: t("dashboard.forumDescription") },
  ];
  return (
    <Container header={<Header variant="h2">{t("dashboard.resourcesTitle")}</Header>}>
      <ColumnLayout columns={4} variant="text-grid">
        {external.map((item) => (
          <SpaceBetween key={item.href} size="xxs">
            <Link href={item.href} external target="_blank" variant="primary" externalIconAriaLabel={t("common.opensInNewTab")}>{item.text}</Link>
            <Box color="text-body-secondary">{item.description}</Box>
          </SpaceBetween>
        ))}
        <SpaceBetween size="xxs">
          <Link href="/api-explorer" variant="primary">{t("dashboard.apiExplorerLink")}</Link>
          <Box color="text-body-secondary">{t("dashboard.apiExplorerDescription")}</Box>
        </SpaceBetween>
      </ColumnLayout>
    </Container>
  );
}
